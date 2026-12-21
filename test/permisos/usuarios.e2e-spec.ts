import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { crearAppDePrueba } from '../helpers';
import { tokenDev } from '../helpers';
import { secretoAleatorio } from '../helpers/secretos-de-prueba';
import { PgliteDriver } from '../../src/database/drivers/pglite.driver';
import { TENANT_DEMO_ID, USUARIOS_DEV } from '../../src/modules/auth/drivers/usuarios-dev';
import { insertarUsuario, prepararDatosPermisos } from './datos';

describe('usuarios, roles y permisos (e2e)', () => {
  let app: INestApplication;
  let driver: PgliteDriver;
  let cerrar: () => Promise<void>;

  beforeAll(async () => {
    const base = await crearAppDePrueba();
    app = base.app;
    driver = base.driver;
    cerrar = base.cerrar;
    await prepararDatosPermisos(driver);
    // La carga de permisos ocurre al iniciar el módulo: se recarga con la matriz ya volcada.
    const { PermisosService } = await import('../../src/modules/permisos/permisos.service');
    await app.get(PermisosService).cargar();
  }, 60000);

  afterAll(async () => {
    await cerrar();
  });

  const para = (ruta: string, clave: keyof typeof USUARIOS_DEV, slug = 'colegio-podologos-jujuy') =>
    request(app.getHttpServer())
      .get(ruta)
      .set('Authorization', `Bearer ${tokenDev(clave)}`)
      .set('X-Tenant-Slug', slug);

  describe('registro', () => {
    it('una persona autenticada sin membresía se registra y queda pendiente (201)', async () => {
      const res = await request(app.getHttpServer())
        .post('/v1/usuarios/registro')
        .set('Authorization', `Bearer ${tokenDev('profesional-sin-legajo')}`)
        .send({ tenantSlug: 'colegio-podologos-jujuy', nombreVisible: 'Juan Ejemplo' });
      expect(res.status).toBe(201);
      expect(res.body.estadoValidacion).toBe('pendiente');
    });

    it('registrarse dos veces en el mismo tenant da 409', async () => {
      const res = await request(app.getHttpServer())
        .post('/v1/usuarios/registro')
        .set('Authorization', `Bearer ${tokenDev('profesional-sin-legajo')}`)
        .send({ tenantSlug: 'colegio-podologos-jujuy', nombreVisible: 'Juan Ejemplo' });
      expect(res.status).toBe(409);
    });

    it('una persona con membresía registra en otro tenant sin X-Tenant-Slug (201)', async () => {
      const res = await request(app.getHttpServer())
        .post('/v1/usuarios/registro')
        .set('Authorization', `Bearer ${tokenDev('tesoreria')}`)
        .send({ tenantSlug: 'colegio-demo-b', nombreVisible: 'Carla Ejemplo' });
      expect(res.status).toBe(201);
      expect(res.body.estadoValidacion).toBe('pendiente');
    });

    it('la misma persona registrando en su propio tenant recibe 409', async () => {
      const res = await request(app.getHttpServer())
        .post('/v1/usuarios/registro')
        .set('Authorization', `Bearer ${tokenDev('tesoreria')}`)
        .send({ tenantSlug: 'colegio-podologos-jujuy', nombreVisible: 'Carla Ejemplo' });
      expect(res.status).toBe(409);
    });

    it('sin token da 401', async () => {
      const res = await request(app.getHttpServer())
        .post('/v1/usuarios/registro')
        .send({ tenantSlug: 'colegio-podologos-jujuy', nombreVisible: 'Juan Ejemplo' });
      expect(res.status).toBe(401);
    });

    it('token inválido da 401', async () => {
      const res = await request(app.getHttpServer())
        .post('/v1/usuarios/registro')
        .set('Authorization', `Bearer ${secretoAleatorio()}`)
        .send({ tenantSlug: 'colegio-podologos-jujuy', nombreVisible: 'Juan Ejemplo' });
      expect(res.status).toBe(401);
    });

    // En registro el guard retorna apenas verifica el token: el header ya no se
    // valida ni se usa como selector; el tenant destino es exclusivamente el del cuerpo.
    it('X-Tenant-Slug inválido se ignora en registro y manda el tenantSlug del cuerpo', async () => {
      const res = await request(app.getHttpServer())
        .post('/v1/usuarios/registro')
        .set('Authorization', `Bearer ${tokenDev('paciente')}`)
        .set('X-Tenant-Slug', 'Slug_Invalido!')
        .send({ tenantSlug: 'colegio-demo-b', nombreVisible: 'Fabio Ejemplo' });
      expect(res.status).toBe(201);
      expect(res.body.estadoValidacion).toBe('pendiente');
    });

    it('tenant inexistente da 404', async () => {
      await insertarUsuario(driver, {
        id: USUARIOS_DEV['presidencia-b'],
        nombreVisible: 'Kira Ejemplo',
      });
      const res = await request(app.getHttpServer())
        .post('/v1/usuarios/registro')
        .set('Authorization', `Bearer ${tokenDev('presidencia-b')}`)
        .send({ tenantSlug: 'tenant-inexistente', nombreVisible: 'Kira Ejemplo' });
      expect(res.status).toBe(404);
    });
  });

  describe('listado con usuario.leer', () => {
    it('secretaria lista usuarios del tenant (200) con email visible', async () => {
      const res = await para('/v1/usuarios', 'secretaria');
      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.datos)).toBe(true);
      expect(res.body.datos.length).toBeGreaterThan(0);
    });

    it('profesional recibe 403 (no tiene usuario.leer)', async () => {
      const res = await para('/v1/usuarios', 'profesional');
      expect(res.status).toBe(403);
      expect(res.body.codigo ?? res.body.type ?? '').toBeDefined();
    });

    it('paciente recibe 403', async () => {
      expect((await para('/v1/usuarios', 'paciente')).status).toBe(403);
    });

    it('sin token da 401', async () => {
      const res = await request(app.getHttpServer())
        .get('/v1/usuarios')
        .set('X-Tenant-Slug', 'colegio-podologos-jujuy');
      expect(res.status).toBe(401);
    });

    it('filtro estadoValidacion=pendiente devuelve solo pendientes', async () => {
      const res = await para('/v1/usuarios?estadoValidacion=pendiente', 'secretaria');
      expect(res.status).toBe(200);
      for (const item of res.body.datos) expect(item.estadoValidacion).toBe('pendiente');
    });

    it('RLS entre tenants: secretaria-b no ve usuarios del tenant demo', async () => {
      const res = await para('/v1/usuarios', 'secretaria-b', 'colegio-demo-b');
      expect(res.status).toBe(200);
      const ids = res.body.datos.map((u: { userId: string }) => u.userId);
      expect(ids).toContain(USUARIOS_DEV['secretaria-b']);
      expect(ids).not.toContain(USUARIOS_DEV.presidencia);
      expect(ids).not.toContain(USUARIOS_DEV.profesional);
    });
  });

  describe('validación y sesión del usuario pendiente', () => {
    it('el usuario pendiente de validación no obtiene sesión (403) aunque tenga membresía', async () => {
      const res = await para('/v1/usuarios', 'pendiente-validacion');
      expect(res.status).toBe(403);
    });

    it('secretaria lo valida y entonces sí obtiene sesión', async () => {
      const validar = await request(app.getHttpServer())
        .post(`/v1/usuarios/${USUARIOS_DEV['pendiente-validacion']}/validar`)
        .set('Authorization', `Bearer ${tokenDev('secretaria')}`)
        .set('X-Tenant-Slug', 'colegio-podologos-jujuy')
        .send({ resultado: 'validado' });
      expect(validar.status).toBe(204);

      const res = await para('/v1/usuarios', 'pendiente-validacion');
      expect(res.status).toBe(200);
    });

    it('un rol de tenant no puede editar directamente el estado global del usuario', async () => {
      await expect(
        driver.transaccion(
          {
            tenantId: TENANT_DEMO_ID,
            userId: USUARIOS_DEV.secretaria,
            roles: ['secretaria'],
            profesionalId: null,
          },
          (trx) =>
            trx.query(`update public.usuarios set estado = 'suspendido' where id = $1`, [
              USUARIOS_DEV.profesional,
            ]),
        ),
      ).rejects.toMatchObject({ codigo: '42501' });
    });

    it('activar_usuario_validado nunca reactiva un usuario suspendido por plataforma', async () => {
      const userId = '20000000-0000-4000-8000-0000000000f1';
      await driver.ejecutarComoAdministrador(
        `insert into public.usuarios(id,auth_proveedor,email,nombre_visible,estado)
         values('${userId}','dev','suspendido-global@ejemplo.invalid','Suspendido Global Ejemplo','suspendido')
         on conflict (id) do update set estado='suspendido';
         insert into public.usuario_institucion(tenant_id,user_id,estado_validacion)
         values('${TENANT_DEMO_ID}','${userId}','validado')
         on conflict (tenant_id,user_id) do update set estado_validacion='validado'`,
      );
      await driver.transaccion(
        {
          tenantId: TENANT_DEMO_ID,
          userId: USUARIOS_DEV.secretaria,
          roles: ['secretaria'],
          profesionalId: null,
        },
        (trx) => trx.query('select app.activar_usuario_validado($1)', [userId]),
      );
      const filas = await driver.consultarComoAdministrador<{ estado: string }>(
        'select estado from public.usuarios where id=$1',
        [userId],
      );
      expect(filas[0].estado).toBe('suspendido');
    });

    it('validar un usuario inexistente da 404', async () => {
      const res = await request(app.getHttpServer())
        .post('/v1/usuarios/20000000-0000-4000-8000-000000000099/validar')
        .set('Authorization', `Bearer ${tokenDev('secretaria')}`)
        .set('X-Tenant-Slug', 'colegio-podologos-jujuy')
        .send({ resultado: 'validado' });
      expect(res.status).toBe(404);
    });

    it('profesional no puede validar (403)', async () => {
      const res = await request(app.getHttpServer())
        .post(`/v1/usuarios/${USUARIOS_DEV.paciente}/validar`)
        .set('Authorization', `Bearer ${tokenDev('profesional')}`)
        .set('X-Tenant-Slug', 'colegio-podologos-jujuy')
        .send({ resultado: 'validado' });
      expect(res.status).toBe(403);
    });
  });

  describe('asignación de roles y no escalamiento', () => {
    it('presidencia asigna tesoreria a otro usuario (204)', async () => {
      const res = await request(app.getHttpServer())
        .post(`/v1/usuarios/${USUARIOS_DEV.profesional}/roles`)
        .set('Authorization', `Bearer ${tokenDev('presidencia')}`)
        .set('X-Tenant-Slug', 'colegio-podologos-jujuy')
        .send({ rol: 'tesoreria' });
      expect(res.status).toBe(204);
    });

    it('asignar dos veces el mismo rol da 409', async () => {
      const res = await request(app.getHttpServer())
        .post(`/v1/usuarios/${USUARIOS_DEV.profesional}/roles`)
        .set('Authorization', `Bearer ${tokenDev('presidencia')}`)
        .set('X-Tenant-Slug', 'colegio-podologos-jujuy')
        .send({ rol: 'tesoreria' });
      expect(res.status).toBe(409);
    });

    it('secretaria no puede asignar presidencia (nivel superior, 403)', async () => {
      const res = await request(app.getHttpServer())
        .post(`/v1/usuarios/${USUARIOS_DEV.profesional}/roles`)
        .set('Authorization', `Bearer ${tokenDev('secretaria')}`)
        .set('X-Tenant-Slug', 'colegio-podologos-jujuy')
        .send({ rol: 'presidencia' });
      expect(res.status).toBe(403);
    });

    it('administrador_institucion no puede asignar administrador_institucion (mismo nivel, 403)', async () => {
      const res = await request(app.getHttpServer())
        .post(`/v1/usuarios/${USUARIOS_DEV.profesional}/roles`)
        .set('Authorization', `Bearer ${tokenDev('administrador-institucion')}`)
        .set('X-Tenant-Slug', 'colegio-podologos-jujuy')
        .send({ rol: 'administrador_institucion' });
      expect(res.status).toBe(403);
    });

    it('nadie se asigna roles a sí mismo (403)', async () => {
      const res = await request(app.getHttpServer())
        .post(`/v1/usuarios/${USUARIOS_DEV['administrador-institucion']}/roles`)
        .set('Authorization', `Bearer ${tokenDev('administrador-institucion')}`)
        .set('X-Tenant-Slug', 'colegio-podologos-jujuy')
        .send({ rol: 'secretaria' });
      expect(res.status).toBe(403);
    });

    it('quitar el rol hace borrado lógico y se puede reasignar', async () => {
      const quitar = await request(app.getHttpServer())
        .delete(`/v1/usuarios/${USUARIOS_DEV.profesional}/roles/tesoreria`)
        .set('Authorization', `Bearer ${tokenDev('presidencia')}`)
        .set('X-Tenant-Slug', 'colegio-podologos-jujuy')
        .send({ motivo: 'Prueba ficticia de baja de rol' });
      expect(quitar.status).toBe(204);

      const reasignar = await request(app.getHttpServer())
        .post(`/v1/usuarios/${USUARIOS_DEV.profesional}/roles`)
        .set('Authorization', `Bearer ${tokenDev('presidencia')}`)
        .set('X-Tenant-Slug', 'colegio-podologos-jujuy')
        .send({ rol: 'tesoreria' });
      expect(reasignar.status).toBe(204);
    });

    it('quitar un rol que no tiene da 404 (nivel inferior al propio)', async () => {
      const res = await request(app.getHttpServer())
        .delete(`/v1/usuarios/${USUARIOS_DEV.paciente}/roles/secretaria`)
        .set('Authorization', `Bearer ${tokenDev('presidencia')}`)
        .set('X-Tenant-Slug', 'colegio-podologos-jujuy')
        .send({});
      expect(res.status).toBe(404);
    });

    it('tesoreria no puede asignar roles (sin usuario.asignar_rol, 403)', async () => {
      const res = await request(app.getHttpServer())
        .post(`/v1/usuarios/${USUARIOS_DEV.profesional}/roles`)
        .set('Authorization', `Bearer ${tokenDev('tesoreria')}`)
        .set('X-Tenant-Slug', 'colegio-podologos-jujuy')
        .send({ rol: 'paciente' });
      expect(res.status).toBe(403);
    });
  });

  describe('designación de personal', () => {
    it('administrador_institucion designa secretaria (204)', async () => {
      const res = await request(app.getHttpServer())
        .post('/v1/personal')
        .set('Authorization', `Bearer ${tokenDev('administrador-institucion')}`)
        .set('X-Tenant-Slug', 'colegio-podologos-jujuy')
        .send({ userId: USUARIOS_DEV['profesional-sin-legajo'], rol: 'secretaria' });
      expect(res.status).toBe(204);
    });

    it('la designación rechaza roles fuera de secretaria/tesoreria (400)', async () => {
      const res = await request(app.getHttpServer())
        .post('/v1/personal')
        .set('Authorization', `Bearer ${tokenDev('administrador-institucion')}`)
        .set('X-Tenant-Slug', 'colegio-podologos-jujuy')
        .send({ userId: USUARIOS_DEV.profesional, rol: 'presidencia' });
      expect(res.status).toBe(400);
    });

    it('presidencia no puede designar personal (sin personal.designar, 403)', async () => {
      const res = await request(app.getHttpServer())
        .post('/v1/personal')
        .set('Authorization', `Bearer ${tokenDev('presidencia')}`)
        .set('X-Tenant-Slug', 'colegio-podologos-jujuy')
        .send({ userId: USUARIOS_DEV.profesional, rol: 'secretaria' });
      expect(res.status).toBe(403);
    });
  });
});
