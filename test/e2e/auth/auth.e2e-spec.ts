import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { createHmac } from 'node:crypto';
import request from 'supertest';
import { AppModule } from '../../../src/app.module';
import { configureApp } from '../../../src/app.setup';
import { DB_DRIVER } from '../../../src/database/db-driver';
import { AUTH_DRIVER, AuthDriver } from '../../../src/modules/auth/drivers/auth-driver';
import { DevAuthDriver } from '../../../src/modules/auth/drivers/dev-auth.driver';
import { SupabaseAuthDriver } from '../../../src/modules/auth/drivers/supabase-auth.driver';
import {
  USUARIOS_DEV,
  ClaveUsuarioDev,
  TENANT_DEMO_ID,
  TENANT_DEMO_B_ID,
} from '../../../src/modules/auth/drivers/usuarios-dev';
import {
  crearAppDePrueba,
  insertarMembresia,
  insertarTenantFicticio,
  SECRETO_TEST,
  tokenDev,
} from '../../helpers';
import { crearBaseDePrueba } from '../../helpers/base-de-prueba';
import { sincronizarPermisos } from '../../../src/modules/permisos/sincronizar-permisos';
import { PgliteDriver } from '../../../src/database/drivers/pglite.driver';

function firmarCrudo(
  secreto: string,
  payload: Record<string, unknown>,
  header: Record<string, unknown> = { alg: 'HS256', typ: 'JWT' },
): string {
  const b64 = (x: object) => Buffer.from(JSON.stringify(x)).toString('base64url');
  const cuerpo = `${b64(header)}.${b64(payload)}`;
  const firma = createHmac('sha256', secreto).update(cuerpo).digest('base64url');
  return `${cuerpo}.${firma}`;
}

function autenticado(clave: ClaveUsuarioDev, tenantSlug?: string) {
  const pedido = request(app.getHttpServer())
    .get('/v1/auth/me')
    .set('Authorization', `Bearer ${tokenDev(clave)}`);
  return tenantSlug ? pedido.set('X-Tenant-Slug', tenantSlug) : pedido;
}

let app: INestApplication;
let cerrar: () => Promise<void>;
let driver: PgliteDriver;

/**
 * `app.membresias_de_usuario` (WI-U) solo devuelve membresías de usuarios
 * activos y validados en la institución: cada usuario de prueba necesita su
 * fila en `usuarios` y en `usuario_institucion` por tenant. Datos ficticios.
 */
async function insertarUsuarioValidado(
  driver: PgliteDriver,
  e: { userId: string; tenantId: string; nombre: string },
): Promise<void> {
  await driver.ejecutarComoAdministrador(
    `insert into public.usuarios(id, auth_proveedor, nombre_visible, estado)
     values('${e.userId}', 'dev', '${e.nombre}', 'activo')
     on conflict (id) do nothing`,
  );
  await driver.ejecutarComoAdministrador(
    `insert into public.usuario_institucion(tenant_id, user_id, estado_validacion)
     values('${e.tenantId}', '${e.userId}', 'validado')
     on conflict (tenant_id, user_id) do nothing`,
  );
}

beforeAll(async () => {
  // La matriz rol × permiso se vuelca antes de levantar la app:
  // PermisosService la carga de rol_permiso en onModuleInit.
  const base = await crearBaseDePrueba();
  await sincronizarPermisos(base.driver);
  const prueba = await crearAppDePrueba({
    driver: base.driver,
    env: { THROTTLE_AUTH_POR_MINUTO: '100000', THROTTLE_GLOBAL_POR_MINUTO: '100000' },
  });
  app = prueba.app;
  cerrar = prueba.cerrar;
  driver = prueba.driver;
  // Orden exigido por las FK: tenants → usuarios + usuario_institucion → membresias.
  await insertarTenantFicticio(driver, {
    id: TENANT_DEMO_ID,
    slug: 'colegio-podologos-jujuy',
    nombre: 'Colegio Demo',
  });
  await insertarTenantFicticio(driver, {
    id: TENANT_DEMO_B_ID,
    slug: 'colegio-demo-b',
    nombre: 'Colegio Demo B',
  });
  let n = 0;
  const enDemo = [
    USUARIOS_DEV.presidencia,
    USUARIOS_DEV.secretaria,
    USUARIOS_DEV.tesoreria,
    USUARIOS_DEV['administrador-institucion'],
    USUARIOS_DEV.profesional,
    USUARIOS_DEV['profesional-sin-legajo'],
    USUARIOS_DEV.paciente,
    USUARIOS_DEV['multi-tenant'],
  ];
  const enDemoB = [
    USUARIOS_DEV['multi-tenant'],
    USUARIOS_DEV['secretaria-b'],
    USUARIOS_DEV['presidencia-b'],
    USUARIOS_DEV['tesoreria-b'],
    USUARIOS_DEV['administrador-institucion-b'],
    USUARIOS_DEV['profesional-b'],
    USUARIOS_DEV['paciente-b'],
  ];
  for (const userId of enDemo) {
    n += 1;
    await insertarUsuarioValidado(driver, {
      userId,
      tenantId: TENANT_DEMO_ID,
      nombre: `Ana Ejemplo ${n}`,
    });
  }
  for (const userId of enDemoB) {
    n += 1;
    await insertarUsuarioValidado(driver, {
      userId,
      tenantId: TENANT_DEMO_B_ID,
      nombre: `Ana Ejemplo ${n}`,
    });
  }
  // Membresías de los usuarios demo (reemplaza insertarDatosAuthDePrueba,
  // que hoy no conoce las tablas usuarios/usuario_institucion de WI-U).
  for (const [rol, usuario] of [
    ['presidencia', USUARIOS_DEV.presidencia],
    ['secretaria', USUARIOS_DEV.secretaria],
    ['tesoreria', USUARIOS_DEV.tesoreria],
    ['administrador_institucion', USUARIOS_DEV['administrador-institucion']],
    ['profesional', USUARIOS_DEV.profesional],
    ['profesional', USUARIOS_DEV['profesional-sin-legajo']],
    ['paciente', USUARIOS_DEV.paciente],
    ['secretaria', USUARIOS_DEV['multi-tenant']],
  ] as const)
    await insertarMembresia(driver, { tenantId: TENANT_DEMO_ID, userId: usuario, rol });
  await insertarMembresia(driver, {
    tenantId: TENANT_DEMO_B_ID,
    userId: USUARIOS_DEV['multi-tenant'],
    rol: 'secretaria',
  });
  await insertarMembresia(driver, {
    tenantId: TENANT_DEMO_B_ID,
    userId: USUARIOS_DEV['secretaria-b'],
    rol: 'secretaria',
  });
  // Los usuarios "-b" completan el aislamiento entre tenants (§5).
  for (const [rol, usuario] of [
    ['presidencia', USUARIOS_DEV['presidencia-b']],
    ['tesoreria', USUARIOS_DEV['tesoreria-b']],
    ['administrador_institucion', USUARIOS_DEV['administrador-institucion-b']],
    ['profesional', USUARIOS_DEV['profesional-b']],
    ['paciente', USUARIOS_DEV['paciente-b']],
  ] as const)
    await insertarMembresia(driver, { tenantId: TENANT_DEMO_B_ID, userId: usuario, rol });
});

afterAll(async () => {
  await cerrar();
});

describe('HU-0.2/HU-0.3: POST /v1/auth/dev/sesion y GET /v1/auth/me', () => {
  const conMembresiaEnDemo: [ClaveUsuarioDev, string][] = [
    ['presidencia', 'presidencia'],
    ['secretaria', 'secretaria'],
    ['tesoreria', 'tesoreria'],
    ['administrador-institucion', 'administrador_institucion'],
    ['profesional', 'profesional'],
    ['profesional-sin-legajo', 'profesional'],
    ['paciente', 'paciente'],
  ];
  const conMembresiaEnDemoB: [ClaveUsuarioDev, string][] = [
    ['secretaria-b', 'secretaria'],
    ['presidencia-b', 'presidencia'],
    ['tesoreria-b', 'tesoreria'],
    ['administrador-institucion-b', 'administrador_institucion'],
    ['profesional-b', 'profesional'],
    ['paciente-b', 'paciente'],
  ];

  it.each([...conMembresiaEnDemo, ...conMembresiaEnDemoB])(
    'login dev de %s devuelve token y /me responde con su rol y tenant',
    async (clave, rolEsperado) => {
      const login = await request(app.getHttpServer())
        .post('/v1/auth/dev/sesion')
        .send({ usuario: clave })
        .expect(200);
      expect(typeof login.body.accessToken).toBe('string');
      expect(new Date(login.body.expiraEn).toISOString()).toBe(login.body.expiraEn);

      const slug = conMembresiaEnDemoB.some(([c]) => c === clave)
        ? 'colegio-demo-b'
        : 'colegio-podologos-jujuy';
      const me = await request(app.getHttpServer())
        .get('/v1/auth/me')
        .set('Authorization', `Bearer ${login.body.accessToken}`)
        .set('X-Tenant-Slug', slug)
        .expect(200);
      expect(me.body.userId).toBe(USUARIOS_DEV[clave]);
      expect(me.body.tenant.slug).toBe(slug);
      expect(me.body.tenant.nombre).toBeTruthy();
      expect(me.body.roles).toContain(rolEsperado);
      expect(me.body).toHaveProperty('permisos');
      expect(me.body).toHaveProperty('profesionalId');
    },
  );

  it('multi-tenant inicia sesión y elige tenant con el selector', async () => {
    const login = await request(app.getHttpServer())
      .post('/v1/auth/dev/sesion')
      .send({ usuario: 'multi-tenant' })
      .expect(200);
    const me = await request(app.getHttpServer())
      .get('/v1/auth/me')
      .set('Authorization', `Bearer ${login.body.accessToken}`)
      .set('X-Tenant-Slug', 'colegio-demo-b')
      .expect(200);
    expect(me.body.tenant.slug).toBe('colegio-demo-b');
    expect(me.body.tenant.id).toBe(TENANT_DEMO_B_ID);
  });

  it('una clave desconocida responde 401 NO_AUTENTICADO uniforme', async () => {
    const res = await request(app.getHttpServer())
      .post('/v1/auth/dev/sesion')
      .send({ usuario: 'no-existe' })
      .expect(401);
    expect(res.body.codigo).toBe('NO_AUTENTICADO');
    expect(res.body.detalle ?? res.body.detail ?? '').not.toContain('no-existe');
  });

  it('los usuarios sin membresía inician sesión pero /me responde 403', async () => {
    for (const clave of ['pendiente-validacion', 'administrador-plataforma'] as const) {
      const login = await request(app.getHttpServer())
        .post('/v1/auth/dev/sesion')
        .send({ usuario: clave })
        .expect(200);
      await request(app.getHttpServer())
        .get('/v1/auth/me')
        .set('Authorization', `Bearer ${login.body.accessToken}`)
        .expect(403);
    }
  });

  it('un cuerpo inválido responde 400', async () => {
    await request(app.getHttpServer()).post('/v1/auth/dev/sesion').send({}).expect(400);
  });

  it('/me sin token responde 401', async () => {
    const res = await request(app.getHttpServer()).get('/v1/auth/me').expect(401);
    expect(res.body.codigo).toBe('NO_AUTENTICADO');
  });
});

describe('tokens dev inválidos: 401 NO_AUTENTICADO', () => {
  const casos: [string, () => string][] = [
    [
      'token alterado',
      () => {
        const token = tokenDev('secretaria');
        return `${token.slice(0, -2)}xx`;
      },
    ],
    [
      'token vencido',
      () =>
        firmarCrudo(SECRETO_TEST, {
          sub: USUARIOS_DEV.secretaria,
          iss: 'dev',
          iat: Math.floor(Date.now() / 1000) - 7200,
          exp: Math.floor(Date.now() / 1000) - 3600,
        }),
    ],
    [
      'token firmado con otro secreto',
      () =>
        new DevAuthDriver('otro-secreto-de-prueba-con-32-caracteres', 'test').firmar(
          USUARIOS_DEV.secretaria,
        ),
    ],
    [
      'token sin sub UUID',
      () =>
        firmarCrudo(SECRETO_TEST, {
          sub: 'no-es-uuid',
          iss: 'dev',
          iat: Math.floor(Date.now() / 1000),
          exp: Math.floor(Date.now() / 1000) + 3600,
        }),
    ],
    [
      'token con alg distinto',
      () =>
        firmarCrudo(
          SECRETO_TEST,
          {
            sub: USUARIOS_DEV.secretaria,
            iss: 'dev',
            iat: Math.floor(Date.now() / 1000),
            exp: Math.floor(Date.now() / 1000) + 3600,
          },
          { alg: 'none', typ: 'JWT' },
        ),
    ],
    [
      'token sin exp',
      () =>
        firmarCrudo(SECRETO_TEST, {
          sub: USUARIOS_DEV.secretaria,
          iss: 'dev',
          iat: Math.floor(Date.now() / 1000),
        }),
    ],
    [
      'token con iat futuro (más allá de la tolerancia)',
      () =>
        firmarCrudo(SECRETO_TEST, {
          sub: USUARIOS_DEV.secretaria,
          iss: 'dev',
          iat: Math.floor(Date.now() / 1000) + 3600,
          exp: Math.floor(Date.now() / 1000) + 7200,
        }),
    ],
    [
      'token con JSON inválido en el payload',
      () => {
        const b64 = (x: object) => Buffer.from(JSON.stringify(x)).toString('base64url');
        const payloadRoto = Buffer.from('{{{no es json').toString('base64url');
        const cuerpo = `${b64({ alg: 'HS256', typ: 'JWT' })}.${payloadRoto}`;
        const firma = createHmac('sha256', SECRETO_TEST).update(cuerpo).digest('base64url');
        return `${cuerpo}.${firma}`;
      },
    ],
  ];

  it.each(casos)('%s', async (_nombre, fabricar) => {
    const res = await request(app.getHttpServer())
      .get('/v1/auth/me')
      .set('Authorization', `Bearer ${fabricar()}`)
      .expect(401);
    expect(res.body.codigo).toBe('NO_AUTENTICADO');
  });
});

describe('HU-0.3: selección de tenant (RN-0.8)', () => {
  it('multi-tenant sin selector responde 400 TENANT_REQUERIDO', async () => {
    const res = await autenticado('multi-tenant').expect(400);
    expect(res.body.codigo).toBe('TENANT_REQUERIDO');
  });

  it('multi-tenant con colegio-demo-b recibe ese tenant', async () => {
    const res = await autenticado('multi-tenant', 'colegio-demo-b').expect(200);
    expect(res.body.tenant.slug).toBe('colegio-demo-b');
  });

  it('un slug sin membresía responde 403 SIN_PERMISO uniforme', async () => {
    const res = await autenticado('secretaria', 'colegio-demo-b').expect(403);
    expect(res.body.codigo).toBe('SIN_PERMISO');
    const inexistente = await autenticado('secretaria', 'tenant-que-no-existe').expect(403);
    expect(inexistente.body.codigo).toBe('SIN_PERMISO');
    // El cuerpo no revela si el tenant existe: mismo código y mismo título.
    expect(res.body.titulo ?? res.body.title).toBe(
      inexistente.body.titulo ?? inexistente.body.title,
    );
  });

  it('un X-Tenant-Slug con formato inválido responde 400 SOLICITUD_INVALIDA', async () => {
    const res = await request(app.getHttpServer())
      .get('/v1/auth/me')
      .set('Authorization', `Bearer ${tokenDev('secretaria')}`)
      .set('X-Tenant-Slug', 'Slug Con Espacios!')
      .expect(400);
    expect(res.body.codigo).toBe('SOLICITUD_INVALIDA');
  });
});

describe('POST /v1/auth/cerrar-sesion', () => {
  it('responde 204 con una sesión válida', async () => {
    await request(app.getHttpServer())
      .post('/v1/auth/cerrar-sesion')
      .set('Authorization', `Bearer ${tokenDev('secretaria')}`)
      .expect(204);
  });

  it('sin token responde 401', async () => {
    await request(app.getHttpServer()).post('/v1/auth/cerrar-sesion').expect(401);
  });
});

describe('GET /v1/tenants/actual', () => {
  it('secretaria recibe el tenant demo', async () => {
    const res = await request(app.getHttpServer())
      .get('/v1/tenants/actual')
      .set('Authorization', `Bearer ${tokenDev('secretaria')}`)
      .expect(200);
    expect(res.body).toMatchObject({
      id: TENANT_DEMO_ID,
      slug: 'colegio-podologos-jujuy',
      nombre: 'Colegio Demo',
      tipo: 'colegio',
      zonaHoraria: 'America/Argentina/Jujuy',
    });
  });

  it('secretaria-b recibe el tenant demo-b (aislamiento)', async () => {
    const res = await request(app.getHttpServer())
      .get('/v1/tenants/actual')
      .set('Authorization', `Bearer ${tokenDev('secretaria-b')}`)
      .expect(200);
    expect(res.body.id).toBe(TENANT_DEMO_B_ID);
    expect(res.body.slug).toBe('colegio-demo-b');
  });

  it('el viejo GET /v1/tenants ya no existe como listado', async () => {
    const res = await request(app.getHttpServer())
      .get('/v1/tenants')
      .set('Authorization', `Bearer ${tokenDev('secretaria')}`);
    expect([403, 404]).toContain(res.status);
  });
});

describe('driver dev en producción', () => {
  it('no arranca con NODE_ENV=production', () => {
    expect(
      () => new DevAuthDriver('secreto-de-prueba-con-al-menos-32-caracteres', 'production'),
    ).toThrow(/producción/);
  });

  it('el driver supabase lanza al iniciar', () => {
    expect(() => new SupabaseAuthDriver()).toThrow(/no implementado/);
  });
});

describe('/v1/auth/dev/sesion con AUTH_DRIVER=supabase', () => {
  let appSupabase: INestApplication;
  let cerrarSupabase: () => Promise<void>;

  beforeAll(async () => {
    const anterior = { ...process.env };
    process.env.NODE_ENV = 'test';
    process.env.DB_DRIVER = 'pglite';
    process.env.PGLITE_DATA_DIR = 'memory://';
    process.env.AUTH_DRIVER = 'supabase';
    process.env.DEV_AUTH_SECRET = SECRETO_TEST;
    process.env.CURSOR_SECRET = SECRETO_TEST;
    const base = await crearBaseDePrueba();
    // El driver supabase lanza al iniciar: se reemplaza por uno falso solo
    // para probar que la ruta de desarrollo no existe con esa configuración.
    const driverFalso: AuthDriver = {
      nombre: 'supabase',
      verificar: () => Promise.reject(new Error('no implementado')),
    };
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(DB_DRIVER)
      .useValue(base.driver)
      .overrideProvider(AUTH_DRIVER)
      .useValue(driverFalso)
      .compile();
    appSupabase = moduleRef.createNestApplication();
    configureApp(appSupabase);
    await appSupabase.init();
    cerrarSupabase = async () => {
      await appSupabase.close();
      await base.cerrar();
      for (const clave of Object.keys(process.env))
        if (!(clave in anterior)) delete process.env[clave];
      Object.assign(process.env, anterior);
    };
  });

  afterAll(async () => {
    await cerrarSupabase();
  });

  it('la ruta no existe (404)', async () => {
    await request(appSupabase.getHttpServer())
      .post('/v1/auth/dev/sesion')
      .send({ usuario: 'secretaria' })
      .expect(404);
  });
});
