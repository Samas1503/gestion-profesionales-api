import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { crearAppDePrueba } from '../../helpers';

describe('/health y /health/ready (RN-0.28)', () => {
  describe('con la base disponible', () => {
    let app: INestApplication;
    let cerrar: () => Promise<void>;

    beforeAll(async () => {
      const prueba = await crearAppDePrueba();
      app = prueba.app;
      cerrar = prueba.cerrar;
    });

    afterAll(async () => {
      await cerrar();
    });

    it('GET /health responde 200 sin token ni base', async () => {
      await request(app.getHttpServer())
        .get('/health')
        .expect(200)
        .expect({ status: 'ok', service: 'gestion-profesionales-api' });
    });

    it('GET /health/ready responde 200 con status ready', async () => {
      const res = await request(app.getHttpServer()).get('/health/ready').expect(200);
      expect(res.body).toEqual({ status: 'ready' });
    });
  });

  describe('con la base caída', () => {
    it('GET /health/ready responde 503 problem+json SERVICIO_NO_DISPONIBLE y /health sigue vivo', async () => {
      const prueba = await crearAppDePrueba();
      // Simulamos la caída cerrando el driver después de arrancar la app.
      await prueba.driver.cerrar();
      const res = await request(prueba.app.getHttpServer()).get('/health/ready').expect(503);
      expect(res.headers['content-type']).toContain('application/problem+json');
      expect(res.body.codigo).toBe('SERVICIO_NO_DISPONIBLE');
      await request(prueba.app.getHttpServer()).get('/health').expect(200);
      await prueba.cerrar();
    });
  });
});
