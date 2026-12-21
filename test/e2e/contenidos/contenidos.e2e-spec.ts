import './entorno-de-prueba';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { crearAppDePrueba, tokenDev } from '../../helpers';
import {
  TENANT_DEMO_B_ID,
  TENANT_DEMO_ID,
  TENANT_DEMO_SLUG,
  USUARIOS_DEV,
} from '../../../src/modules/auth/drivers/usuarios-dev';
import { PgliteDriver } from '../../../src/database/drivers/pglite.driver';
import { nombreSchemaTenant } from '../../../src/database/provisionamiento/schema-nombre';

const SLUG = 'colegio-podologos-jujuy';
const SLUG_B = 'colegio-demo-b';
const SCHEMA_DEMO = nombreSchemaTenant(TENANT_DEMO_ID, TENANT_DEMO_SLUG);

let app: INestApplication;
let driver: PgliteDriver;
let cerrar: () => Promise<void>;

/** Datos ficticios: membresías con usuario activo y validado (lo exige app.membresias_de_usuario). */
async function insertarUsuarioValidado(userId: string, tenantId: string, nombre: string) {
  await driver.ejecutarComoAdministrador(
    `insert into public.usuarios(id, auth_proveedor, nombre_visible, estado)
     values('${userId}', 'dev', '${nombre}', 'activo')
     on conflict (id) do nothing`,
  );
  await driver.ejecutarComoAdministrador(
    `insert into public.usuario_institucion(tenant_id, user_id, estado_validacion)
     values('${tenantId}', '${userId}', 'validado')
     on conflict (tenant_id, user_id) do nothing`,
  );
}

beforeAll(async () => {
  // La matriz rol × permiso se vuelca antes de levantar la app:
  // PermisosService la carga de rol_permiso en onModuleInit.
  const { crearBaseDePrueba } = await import('../../helpers');
  const { sincronizarPermisos } =
    await import('../../../src/modules/permisos/sincronizar-permisos');
  const base = await crearBaseDePrueba();
  await sincronizarPermisos(base.driver);
  const prueba = await crearAppDePrueba({
    driver: base.driver,
    env: {
      THROTTLE_GLOBAL_POR_MINUTO: '100000',
      THROTTLE_PUBLICO_POR_MINUTO: '100000',
      THROTTLE_AUTH_POR_MINUTO: '100000',
    },
  });
  app = prueba.app;
  driver = prueba.driver;
  cerrar = prueba.cerrar;
  // Orden exigido por las FK: tenants → usuarios validados → membresías.
  const { insertarTenantFicticio, insertarMembresia } = await import('../../helpers');
  await insertarTenantFicticio(driver, {
    id: TENANT_DEMO_ID,
    slug: SLUG,
    nombre: 'Colegio Demo',
  });
  await insertarTenantFicticio(driver, {
    id: TENANT_DEMO_B_ID,
    slug: SLUG_B,
    nombre: 'Colegio Demo B',
  });
  let n = 0;
  for (const [userId, tenantId] of [
    [USUARIOS_DEV.presidencia, TENANT_DEMO_ID],
    [USUARIOS_DEV.secretaria, TENANT_DEMO_ID],
    [USUARIOS_DEV.tesoreria, TENANT_DEMO_ID],
    [USUARIOS_DEV['administrador-institucion'], TENANT_DEMO_ID],
    [USUARIOS_DEV.profesional, TENANT_DEMO_ID],
    [USUARIOS_DEV.paciente, TENANT_DEMO_ID],
    [USUARIOS_DEV['multi-tenant'], TENANT_DEMO_ID],
    [USUARIOS_DEV['multi-tenant'], TENANT_DEMO_B_ID],
    [USUARIOS_DEV['secretaria-b'], TENANT_DEMO_B_ID],
  ] as const) {
    n += 1;
    await insertarUsuarioValidado(userId, tenantId, `Ana Ejemplo ${n}`);
  }
  for (const [userId, tenantId, rol] of [
    [USUARIOS_DEV.presidencia, TENANT_DEMO_ID, 'presidencia'],
    [USUARIOS_DEV.secretaria, TENANT_DEMO_ID, 'secretaria'],
    [USUARIOS_DEV.tesoreria, TENANT_DEMO_ID, 'tesoreria'],
    [USUARIOS_DEV['administrador-institucion'], TENANT_DEMO_ID, 'administrador_institucion'],
    [USUARIOS_DEV.profesional, TENANT_DEMO_ID, 'profesional'],
    [USUARIOS_DEV.paciente, TENANT_DEMO_ID, 'paciente'],
    [USUARIOS_DEV['multi-tenant'], TENANT_DEMO_ID, 'secretaria'],
    [USUARIOS_DEV['multi-tenant'], TENANT_DEMO_B_ID, 'secretaria'],
    [USUARIOS_DEV['secretaria-b'], TENANT_DEMO_B_ID, 'secretaria'],
  ] as const)
    await insertarMembresia(driver, { tenantId, userId, rol });
});

afterAll(async () => {
  await cerrar();
});

function admin(clave: keyof typeof USUARIOS_DEV, metodo: string, ruta: string) {
  return (request(app.getHttpServer()) as never as Record<string, (r: string) => request.Test>)
    [metodo](ruta)
    .set('Authorization', `Bearer ${tokenDev(clave)}`);
}

function adminB(clave: keyof typeof USUARIOS_DEV, metodo: string, ruta: string) {
  return admin(clave, metodo, ruta).set('X-Tenant-Slug', SLUG_B);
}

async function crearContenido(
  overrides: Record<string, unknown> = {},
  clave: keyof typeof USUARIOS_DEV = 'secretaria',
): Promise<string> {
  const res = await admin(clave, 'post', '/v1/contenidos')
    .send({
      tipo: 'curso',
      titulo: 'Curso de ejemplo',
      cuerpo: 'Contenido de ejemplo del **Instituto Ejemplo**.',
      ...overrides,
    })
    .expect(201);
  return res.body.id as string;
}

describe('contenidos e2e', () => {
  describe('POST /v1/contenidos (HU-3.4)', () => {
    it('presidencia y secretaria crean con 201, Location y Cache-Control no-store', async () => {
      for (const clave of ['presidencia', 'secretaria'] as const) {
        const res = await admin(clave, 'post', '/v1/contenidos')
          .send({ tipo: 'curso', titulo: 'Curso de ejemplo' })
          .expect(201);
        expect(res.headers.location).toMatch(new RegExp(`/v1/contenidos/${res.body.id}`));
        expect(res.headers['cache-control']).toContain('no-store');
        expect(res.body.publicado).toBe(false);
        expect(res.body.creadoEn).toBeTruthy();
      }
    });

    it.each(['tesoreria', 'administrador-institucion', 'profesional', 'paciente'] as const)(
      '%s recibe 403 al crear',
      async (clave) => {
        const res = await admin(clave, 'post', '/v1/contenidos')
          .send({ tipo: 'curso', titulo: 'Curso de ejemplo' })
          .expect(403);
        expect(res.body.codigo).toBe('SIN_PERMISO');
      },
    );

    it('sin token responde 401', async () => {
      await request(app.getHttpServer())
        .post('/v1/contenidos')
        .send({ tipo: 'curso', titulo: 'Curso de ejemplo' })
        .expect(401);
    });

    it.each([
      ['<script>alert(1)</script>'],
      ['mirá <IFRAME src="x"></IFRAME>'],
      ['[clic](JAVASCRIPT:alert(1))'],
      ['<ScRiPt src=x>'],
    ])('rechaza cuerpo peligroso con 400: %s', async (cuerpo) => {
      await admin('secretaria', 'post', '/v1/contenidos')
        .send({ tipo: 'curso', titulo: 'Curso de ejemplo', cuerpo })
        .expect(400);
    });

    it('inicio posterior a fin responde 400', async () => {
      await admin('secretaria', 'post', '/v1/contenidos')
        .send({
          tipo: 'curso',
          titulo: 'Curso de ejemplo',
          inicio: '2027-06-02T10:00:00.000Z',
          fin: '2027-06-01T10:00:00.000Z',
        })
        .expect(400);
    });

    it('abiertoOtrasProvincias en autoridad responde 400 antes de la base', async () => {
      await admin('secretaria', 'post', '/v1/contenidos')
        .send({ tipo: 'autoridad', titulo: 'Autoridad de ejemplo', abiertoOtrasProvincias: true })
        .expect(400);
    });

    it('titulo de un carácter responde 400', async () => {
      await admin('secretaria', 'post', '/v1/contenidos')
        .send({ tipo: 'curso', titulo: 'x' })
        .expect(400);
    });
  });

  describe('GET /v1/contenidos', () => {
    it.each(['presidencia', 'secretaria'] as const)(
      '%s lista con 200 y no-store',
      async (clave) => {
        const res = await admin(clave, 'get', '/v1/contenidos').expect(200);
        expect(Array.isArray(res.body.datos)).toBe(true);
        expect(res.headers['cache-control']).toContain('no-store');
      },
    );

    it.each(['tesoreria', 'administrador-institucion', 'profesional', 'paciente'] as const)(
      '%s recibe 403 al listar',
      async (clave) => {
        await admin(clave, 'get', '/v1/contenidos').expect(403);
      },
    );

    it('sin token responde 401', async () => {
      await request(app.getHttpServer()).get('/v1/contenidos').expect(401);
    });

    it('filtra por tipo y por publicado', async () => {
      await crearContenido({ tipo: 'evento', titulo: 'Evento filtrado ejemplo' });
      const soloCursos = await admin('secretaria', 'get', '/v1/contenidos?tipo=curso').expect(200);
      expect(soloCursos.body.datos.every((c: { tipo: string }) => c.tipo === 'curso')).toBe(true);
      const publicados = await admin('secretaria', 'get', '/v1/contenidos?publicado=true').expect(
        200,
      );
      expect(publicados.body.datos.every((c: { publicado: boolean }) => c.publicado)).toBe(true);
    });
  });

  describe('GET /v1/contenidos/{id}', () => {
    it('presidencia y secretaria leen con 200', async () => {
      const id = await crearContenido();
      for (const clave of ['presidencia', 'secretaria'] as const) {
        const res = await admin(clave, 'get', `/v1/contenidos/${id}`).expect(200);
        expect(res.body.id).toBe(id);
      }
    });

    it.each(['tesoreria', 'administrador-institucion', 'profesional', 'paciente'] as const)(
      '%s recibe 403',
      async (clave) => {
        const id = await crearContenido();
        await admin(clave, 'get', `/v1/contenidos/${id}`).expect(403);
      },
    );

    it('sin token responde 401', async () => {
      const id = await crearContenido();
      await request(app.getHttpServer()).get(`/v1/contenidos/${id}`).expect(401);
    });

    it('inexistente responde 404 uniforme', async () => {
      const res = await admin(
        'secretaria',
        'get',
        '/v1/contenidos/00000000-0000-4000-8000-000000000000',
      ).expect(404);
      expect(res.body.codigo).toBe('NO_ENCONTRADO');
    });

    it('secretaria-b de otro tenant recibe 404 (aislamiento)', async () => {
      const id = await crearContenido();
      await adminB('secretaria-b', 'get', `/v1/contenidos/${id}`).expect(404);
    });
  });

  describe('PATCH /v1/contenidos/{id} (HU-3.4 y HU-3.5)', () => {
    it('presidencia edita el título con 200', async () => {
      const id = await crearContenido();
      const res = await admin('presidencia', 'patch', `/v1/contenidos/${id}`)
        .send({ titulo: 'Curso de ejemplo actualizado' })
        .expect(200);
      expect(res.body.titulo).toBe('Curso de ejemplo actualizado');
    });

    it.each(['tesoreria', 'administrador-institucion', 'profesional', 'paciente'] as const)(
      '%s recibe 403 al editar (HU-3.5)',
      async (clave) => {
        const id = await crearContenido();
        const res = await admin(clave, 'patch', `/v1/contenidos/${id}`)
          .send({ titulo: 'Otro título de ejemplo' })
          .expect(403);
        expect(res.body.codigo).toBe('SIN_PERMISO');
      },
    );

    it('sin token responde 401', async () => {
      const id = await crearContenido();
      await request(app.getHttpServer())
        .patch(`/v1/contenidos/${id}`)
        .send({ titulo: 'Otro título de ejemplo' })
        .expect(401);
    });

    it('cuerpo vacío de cambios responde 400', async () => {
      const id = await crearContenido();
      await admin('secretaria', 'patch', `/v1/contenidos/${id}`).send({}).expect(400);
    });

    it('ciclo completo de publicación: borrador invisible, publicado visible, despublicado invisible', async () => {
      const id = await crearContenido({ publicado: false });
      await request(app.getHttpServer()).get(`/v1/publico/${SLUG}/contenidos/${id}`).expect(404);
      await admin('secretaria', 'patch', `/v1/contenidos/${id}`)
        .send({ publicado: true })
        .expect(200);
      await request(app.getHttpServer()).get(`/v1/publico/${SLUG}/contenidos/${id}`).expect(200);
      await admin('secretaria', 'patch', `/v1/contenidos/${id}`)
        .send({ publicado: false })
        .expect(200);
      await request(app.getHttpServer()).get(`/v1/publico/${SLUG}/contenidos/${id}`).expect(404);
    });

    it('secretaria-b de otro tenant recibe 404 al editar', async () => {
      const id = await crearContenido();
      await adminB('secretaria-b', 'patch', `/v1/contenidos/${id}`)
        .send({ titulo: 'Edición ajena de ejemplo' })
        .expect(404);
    });
  });

  describe('DELETE y restaurar (borrado lógico)', () => {
    it('presidencia y secretaria borran con 204; se oculta del admin y del público', async () => {
      const id = await crearContenido({ publicado: true });
      await admin('presidencia', 'delete', `/v1/contenidos/${id}?motivo=motivo de ejemplo`).expect(
        204,
      );
      await admin('secretaria', 'get', `/v1/contenidos/${id}`).expect(404);
      await request(app.getHttpServer()).get(`/v1/publico/${SLUG}/contenidos/${id}`).expect(404);
      const lista = await admin('secretaria', 'get', '/v1/contenidos?limite=100').expect(200);
      expect(lista.body.datos.some((c: { id: string }) => c.id === id)).toBe(false);
    });

    it.each(['tesoreria', 'administrador-institucion', 'profesional', 'paciente'] as const)(
      '%s recibe 403 al borrar',
      async (clave) => {
        const id = await crearContenido();
        await admin(clave, 'delete', `/v1/contenidos/${id}`).expect(403);
      },
    );

    it('sin token responde 401 al borrar', async () => {
      const id = await crearContenido();
      await request(app.getHttpServer()).delete(`/v1/contenidos/${id}`).expect(401);
    });

    it('restaurar lo devuelve al admin y al público con 200', async () => {
      const id = await crearContenido({ publicado: true });
      await admin('secretaria', 'delete', `/v1/contenidos/${id}`).expect(204);
      const res = await admin('secretaria', 'post', `/v1/contenidos/${id}/restaurar`).expect(200);
      expect(res.body.id).toBe(id);
      await admin('secretaria', 'get', `/v1/contenidos/${id}`).expect(200);
      await request(app.getHttpServer()).get(`/v1/publico/${SLUG}/contenidos/${id}`).expect(200);
    });

    it('restaurar un contenido vigente responde 409 NO_ESTA_ELIMINADO', async () => {
      const id = await crearContenido();
      const res = await admin('secretaria', 'post', `/v1/contenidos/${id}/restaurar`).expect(409);
      expect(res.body.codigo).toBe('NO_ESTA_ELIMINADO');
    });

    it.each(['tesoreria', 'profesional', 'paciente'] as const)(
      '%s recibe 403 al restaurar',
      async (clave) => {
        const id = await crearContenido();
        await admin('secretaria', 'delete', `/v1/contenidos/${id}`).expect(204);
        await admin(clave, 'post', `/v1/contenidos/${id}/restaurar`).expect(403);
      },
    );

    it('sin token responde 401 al restaurar', async () => {
      const id = await crearContenido();
      await request(app.getHttpServer()).post(`/v1/contenidos/${id}/restaurar`).expect(401);
    });

    it('incluirEliminados lo muestra solo a roles autorizados', async () => {
      const id = await crearContenido();
      await admin('secretaria', 'delete', `/v1/contenidos/${id}`).expect(204);
      const con = await admin(
        'presidencia',
        'get',
        '/v1/contenidos?incluirEliminados=true&limite=100',
      ).expect(200);
      expect(con.body.datos.some((c: { id: string }) => c.id === id)).toBe(true);
      const sin = await admin('presidencia', 'get', '/v1/contenidos?limite=100').expect(200);
      expect(sin.body.datos.some((c: { id: string }) => c.id === id)).toBe(false);
    });

    it('no existe DELETE físico para app_user (42501)', async () => {
      const id = await crearContenido();
      await expect(
        driver.transaccion(
          {
            tenantId: TENANT_DEMO_ID,
            userId: USUARIOS_DEV.secretaria,
            roles: ['secretaria'],
            profesionalId: null,
          },
          (trx) => trx.query(`delete from contenidos where id = '${id}'`),
        ),
      ).rejects.toMatchObject({ codigo: '42501' });
    });
  });

  describe('rutas públicas (HU-3.3, HU-3.6 y HU-3.7)', () => {
    it('lista solo publicados con Cache-Control public, max-age=300', async () => {
      await crearContenido({
        tipo: 'autoridad',
        titulo: 'Autoridad publicada ejemplo',
        publicado: true,
      });
      await crearContenido({
        tipo: 'autoridad',
        titulo: 'Autoridad borrador ejemplo',
        publicado: false,
      });
      const res = await request(app.getHttpServer())
        .get(`/v1/publico/${SLUG}/contenidos?tipo=autoridad`)
        .expect(200);
      expect(res.headers['cache-control']).toBe('public, max-age=300');
      const titulos = res.body.datos.map((c: { titulo: string }) => c.titulo);
      expect(titulos).toContain('Autoridad publicada ejemplo');
      expect(titulos).not.toContain('Autoridad borrador ejemplo');
      expect(res.body.datos.every((c: { tipo: string }) => c.tipo === 'autoridad')).toBe(true);
      expect(res.body.datos[0].publicado).toBeUndefined();
    });

    it('detalle público devuelve 200 solo para publicados y 404 uniforme para el resto (HU-3.7)', async () => {
      const borrador = await crearContenido({ publicado: false });
      const publicado = await crearContenido({ publicado: true });
      const res = await request(app.getHttpServer())
        .get(`/v1/publico/${SLUG}/contenidos/${publicado}`)
        .expect(200);
      expect(res.headers['cache-control']).toBe('public, max-age=300');
      const r1 = await request(app.getHttpServer())
        .get(`/v1/publico/${SLUG}/contenidos/${borrador}`)
        .expect(404);
      const r2 = await request(app.getHttpServer())
        .get(`/v1/publico/${SLUG}/contenidos/00000000-0000-4000-8000-000000000000`)
        .expect(404);
      expect(r1.body.codigo).toBe('NO_ENCONTRADO');
      // Mismo cuerpo salvo requestId e instance (que lleva la ruta pedida).
      const { requestId: _a, instance: _i1, ...resto1 } = r1.body;
      const { requestId: _b, instance: _i2, ...resto2 } = r2.body;
      expect(resto2).toEqual(resto1);
    });

    it('contenido de otro tenant no es visible por el slug (IDOR)', async () => {
      const id = await crearContenido({ publicado: true });
      await request(app.getHttpServer()).get(`/v1/publico/${SLUG_B}/contenidos/${id}`).expect(404);
    });

    it('slug desconocido responde 404', async () => {
      await request(app.getHttpServer())
        .get('/v1/publico/colegio-inexistente/contenidos')
        .expect(404);
    });

    it('filtra vigentes abiertos a otras provincias (HU-3.6)', async () => {
      const futuro = '2099-01-01T00:00:00.000Z';
      const pasado = '2020-01-01T00:00:00.000Z';
      const abiertoVigente = await crearContenido({
        titulo: 'Curso abierto vigente ejemplo',
        abiertoOtrasProvincias: true,
        publicado: true,
        fin: futuro,
      });
      await crearContenido({
        titulo: 'Curso cerrado vigente ejemplo',
        abiertoOtrasProvincias: false,
        publicado: true,
        fin: futuro,
      });
      const vencidoAbierto = await crearContenido({
        titulo: 'Curso abierto vencido ejemplo',
        abiertoOtrasProvincias: true,
        publicado: true,
        inicio: pasado,
        fin: '2020-02-01T00:00:00.000Z',
      });
      const res = await request(app.getHttpServer())
        .get(
          `/v1/publico/${SLUG}/contenidos?tipo=curso&abiertoOtrasProvincias=true&vigentes=true&limite=100`,
        )
        .expect(200);
      const ids = res.body.datos.map((c: { id: string }) => c.id);
      expect(ids).toContain(abiertoVigente);
      expect(ids).not.toContain(vencidoAbierto);
      const noVigentes = await request(app.getHttpServer())
        .get(
          `/v1/publico/${SLUG}/contenidos?tipo=curso&abiertoOtrasProvincias=true&vigentes=false&limite=100`,
        )
        .expect(200);
      const idsTodos = noVigentes.body.datos.map((c: { id: string }) => c.id);
      expect(idsTodos).toContain(vencidoAbierto);
    });

    it('la ruta pública no exige token ni X-Tenant-Slug', async () => {
      const res = await request(app.getHttpServer())
        .get(`/v1/publico/${SLUG}/contenidos`)
        .expect(200);
      expect(res.body.datos).toBeDefined();
    });
  });

  describe('auditoría (RN-3.8)', () => {
    async function accionesDe(id: string): Promise<string[]> {
      const filas = await driver.consultarComoAdministrador<{ accion: string }>(
        `select accion from ${SCHEMA_DEMO}.auditoria where recurso_tipo = 'contenido' and recurso_id = $1`,
        [id],
      );
      return filas.map((f) => f.accion);
    }

    it('registra crear, publicar, eliminar y restaurar', async () => {
      const id = await crearContenido({ publicado: false });
      await admin('secretaria', 'patch', `/v1/contenidos/${id}`)
        .send({ publicado: true })
        .expect(200);
      await admin('secretaria', 'delete', `/v1/contenidos/${id}`).expect(204);
      await admin('secretaria', 'post', `/v1/contenidos/${id}/restaurar`).expect(200);
      const acciones = await accionesDe(id);
      expect(acciones).toContain('contenido.crear');
      expect(acciones).toContain('contenido.publicar');
      expect(acciones).toContain('contenido.eliminar');
      expect(acciones).toContain('contenido.restaurar');
    });

    it('registra actualizar y despublicar', async () => {
      const id = await crearContenido({ publicado: true });
      await admin('secretaria', 'patch', `/v1/contenidos/${id}`)
        .send({ titulo: 'Título editado de ejemplo' })
        .expect(200);
      await admin('secretaria', 'patch', `/v1/contenidos/${id}`)
        .send({ publicado: false })
        .expect(200);
      const acciones = await accionesDe(id);
      expect(acciones).toContain('contenido.actualizar');
      expect(acciones).toContain('contenido.despublicar');
    });
  });
});
