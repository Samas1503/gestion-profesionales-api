import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../../../src/app.module';
import { configureApp } from '../../../src/app.setup';
import { ConfiguracionService } from '../../../src/config/configuracion.service';
import { validarConfiguracion } from '../../../src/config/validar-configuracion';
import { Configuracion } from '../../../src/config/configuracion';
import { DB_DRIVER } from '../../../src/database/db-driver';
import { PgliteDriver } from '../../../src/database/drivers/pglite.driver';
import { crearBaseDePrueba, insertarDatosAuthDePrueba } from '../../helpers';

/**
 * Superficie del sandbox serverless: la clave compartida del login dev
 * (`devLoginClave` ← DEV_LOGIN_CLAVE) y el disparo HTTP de workers
 * (`workerTickClave` ← WORKER_TICK_CLAVE). Ambas son opt-in: sin los valores en
 * la configuración el login queda abierto y el tick responde 404 como si la
 * ruta no existiera.
 *
 * Nota de harness: `@nestjs/config` v4 congela la validación al importar el
 * módulo, así que las variables de entorno no pueden variar por boot en tests;
 * por eso la configuración se sobreescribe a nivel provider con
 * `.overrideProvider(ConfiguracionService)`. La lectura de las variables de
 * entorno en sí se cubre en el spec unitario de validación de configuración.
 */
async function crearAppConConfiguracion(
  extra: Partial<Configuracion>,
): Promise<{ app: INestApplication; cerrar: () => Promise<void> }> {
  const configuracionBase = validarConfiguracion({ ...process.env } as Record<string, string>);
  const configuracion: Configuracion = { ...configuracionBase, ...extra };
  const base = await crearBaseDePrueba();
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(DB_DRIVER)
    .useValue(base.driver)
    .overrideProvider(ConfiguracionService)
    .useValue({ obtener: () => configuracion })
    .compile();
  const app = moduleRef.createNestApplication({ rawBody: true });
  configureApp(app);
  await app.init();
  await insertarDatosAuthDePrueba(base.driver as PgliteDriver);
  return {
    app,
    cerrar: async () => {
      await app.close();
      await base.cerrar();
    },
  };
}

describe('Sandbox serverless: login con clave y worker-tick', () => {
  describe('con las claves configuradas', () => {
    let app: INestApplication;
    let cerrar: () => Promise<void>;

    beforeAll(async () => {
      const creada = await crearAppConConfiguracion({
        devLoginClave: 'clave-sandbox-ficticia',
        workerTickClave: 'clave-worker-ficticia',
      });
      app = creada.app;
      cerrar = creada.cerrar;
    });

    afterAll(() => cerrar());

    it('login dev sin clave: 401 uniforme', async () => {
      const res = await request(app.getHttpServer())
        .post('/v1/auth/dev/sesion')
        .send({ usuario: 'secretaria' });
      expect(res.status).toBe(401);
    });

    it('login dev con clave incorrecta: 401 uniforme', async () => {
      const res = await request(app.getHttpServer())
        .post('/v1/auth/dev/sesion')
        .send({ usuario: 'secretaria', clave: 'incorrecta' });
      expect(res.status).toBe(401);
    });

    it('login dev con clave correcta: 200 con token', async () => {
      const res = await request(app.getHttpServer())
        .post('/v1/auth/dev/sesion')
        .send({ usuario: 'secretaria', clave: 'clave-sandbox-ficticia' });
      expect(res.status).toBe(200);
      expect(res.body.accessToken).toBeDefined();
    });

    it('worker-tick sin clave: 401', async () => {
      const res = await request(app.getHttpServer()).post('/v1/interno/worker-tick');
      expect(res.status).toBe(401);
    });

    it('worker-tick con clave incorrecta: 401', async () => {
      const res = await request(app.getHttpServer())
        .post('/v1/interno/worker-tick')
        .set('x-worker-clave', 'incorrecta');
      expect(res.status).toBe(401);
    });

    it('worker-tick con clave correcta: 200 ejecuta un ciclo de ambos workers', async () => {
      const res = await request(app.getHttpServer())
        .post('/v1/interno/worker-tick')
        .set('x-worker-clave', 'clave-worker-ficticia');
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ ok: true });
    });
  });

  describe('sin las claves configuradas (desarrollo local)', () => {
    let app: INestApplication;
    let cerrar: () => Promise<void>;

    beforeAll(async () => {
      const creada = await crearAppConConfiguracion({});
      app = creada.app;
      cerrar = creada.cerrar;
    });

    afterAll(() => cerrar());

    it('login dev sin clave sigue abierto (retrocompatible)', async () => {
      const res = await request(app.getHttpServer())
        .post('/v1/auth/dev/sesion')
        .send({ usuario: 'secretaria' });
      expect(res.status).toBe(200);
    });

    it('worker-tick responde 404 como si la ruta no existiera', async () => {
      const res = await request(app.getHttpServer()).post('/v1/interno/worker-tick');
      expect(res.status).toBe(404);
    });
  });
});
