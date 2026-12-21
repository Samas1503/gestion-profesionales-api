import './env-throttler-bajo';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { crearAppDePrueba } from '../../helpers';

describe('throttler y spoofing de IP (HU-0.14, RN-0.22, RN-0.23)', () => {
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

  it('rotar X-Forwarded-For o X-Real-IP no evade el 429 con TRUST_PROXY=0', async () => {
    const servidor = app.getHttpServer();
    // Dos primeras entran; cada una con una IP de cliente distinta simulada en los headers.
    await request(servidor).get('/health/ready').set('X-Forwarded-For', '203.0.113.1').expect(200);
    await request(servidor).get('/health/ready').set('X-Real-IP', '203.0.113.2').expect(200);
    // La tercera rota ambos headers y aun así cae: la clave es req.ip del socket.
    const res = await request(servidor)
      .get('/health/ready')
      .set('X-Forwarded-For', '203.0.113.3')
      .set('X-Real-IP', '203.0.113.3')
      .expect(429);
    expect(res.headers['content-type']).toContain('application/problem+json');
    expect(res.body.codigo).toBe('DEMASIADAS_SOLICITUDES');
    expect(res.headers['retry-after']).toBeDefined();
  });
});
