import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { configureApp } from '../../src/app.setup';
import { DB_DRIVER } from '../../src/database/db-driver';
import { PgliteDriver } from '../../src/database/drivers/pglite.driver';
import { crearBaseDePrueba } from './base-de-prueba';
import { secretoAleatorio } from './secretos-de-prueba';

// Lo genera test/setup-jest.ts en cada corrida; nunca un literal en el repo.
export const SECRETO_TEST = (process.env.DEV_AUTH_SECRET ??= secretoAleatorio());

export async function crearAppDePrueba(
  opciones: { driver?: PgliteDriver; env?: Record<string, string> } = {},
): Promise<{
  app: INestApplication;
  driver: PgliteDriver;
  cerrar: () => Promise<void>;
}> {
  const anterior = { ...process.env };
  process.env.NODE_ENV = 'test';
  process.env.DB_DRIVER = 'pglite';
  process.env.PGLITE_DATA_DIR = 'memory://';
  process.env.AUTH_DRIVER = 'dev';
  process.env.DEV_AUTH_SECRET = SECRETO_TEST;
  process.env.CURSOR_SECRET = SECRETO_TEST;
  process.env.STORAGE_DRIVER = 'local';
  Object.assign(process.env, opciones.env ?? {});
  const { AppModule } = await import('../../src/app.module');
  const base = opciones.driver
    ? { driver: opciones.driver, cerrar: async () => undefined }
    : await crearBaseDePrueba();
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(DB_DRIVER)
    .useValue(base.driver)
    .compile();
  // rawBody para los tests del webhook de WhatsApp (firma sobre el cuerpo crudo).
  const app = moduleRef.createNestApplication({ rawBody: true });
  configureApp(app);
  await app.init();
  return {
    app,
    driver: base.driver,
    cerrar: async () => {
      await app.close();
      await base.cerrar();
      for (const clave of Object.keys(process.env))
        if (!(clave in anterior)) delete process.env[clave];
      Object.assign(process.env, anterior);
    },
  };
}

// ADR 0020: insertarTenantFicticio provisiona el schema de cada tenant, así
// ambos quedan activos antes de insertar cualquier dato del plano de datos.
// Las membresías siguen siendo control plane (public.*).
export async function insertarDatosAuthDePrueba(driver: PgliteDriver): Promise<void> {
  const { insertarTenantFicticio, insertarMembresia } = await import('./base-de-prueba');
  const { TENANT_DEMO_ID, TENANT_DEMO_B_ID, USUARIOS_DEV } =
    await import('../../src/modules/auth/drivers/usuarios-dev');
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
  for (const [rol, usuario] of [
    ['presidencia', USUARIOS_DEV.presidencia],
    ['secretaria', USUARIOS_DEV.secretaria],
    ['tesoreria', USUARIOS_DEV.tesoreria],
    ['administrador_institucion', USUARIOS_DEV['administrador-institucion']],
    ['profesional', USUARIOS_DEV.profesional],
    ['profesional', USUARIOS_DEV['profesional-sin-legajo']],
    ['paciente', USUARIOS_DEV.paciente],
  ] as const)
    await insertarMembresia(driver, { tenantId: TENANT_DEMO_ID, userId: usuario, rol });
  await insertarMembresia(driver, {
    tenantId: TENANT_DEMO_ID,
    userId: USUARIOS_DEV['multi-tenant'],
    rol: 'secretaria',
  });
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
}

export { request };
