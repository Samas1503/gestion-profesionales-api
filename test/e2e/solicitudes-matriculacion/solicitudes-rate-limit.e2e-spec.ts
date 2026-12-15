import './env-formulario-bajo';
import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { TENANT_DEMO_SLUG } from '../../../src/modules/auth/drivers/usuarios-dev';
import { crearAppSolicitudes } from './entorno-solicitudes';

let app: INestApplication;
let cerrar: () => Promise<void>;

const cuerpo = {
  nombreCompleto: 'Limite Ejemplo',
  email: 'limite@ejemplo.invalid',
  telefono: '+5493884000000',
  documentos: [{ tipo: 'titulo' }],
};

beforeAll(async () => {
  const prueba = await crearAppSolicitudes({
    THROTTLE_FORMULARIO_POR_MINUTO: '2',
    THROTTLE_FORMULARIO_POR_DIA: '3',
  });
  app = prueba.app;
  cerrar = prueba.cerrar;
});

afterAll(async () => {
  await cerrar();
});

describe('HU-3.9: throttler formulario del envío público', () => {
  it('el tercer envío del minuto desde la misma IP responde 429 problem+json con Retry-After', async () => {
    for (let i = 0; i < 2; i += 1) {
      await request(app.getHttpServer())
        .post(`/v1/publico/${TENANT_DEMO_SLUG}/solicitudes-matriculacion`)
        .set('Idempotency-Key', randomUUID())
        .send({ ...cuerpo, email: `limite${i}@ejemplo.invalid` })
        .expect(201);
    }
    const res = await request(app.getHttpServer())
      .post(`/v1/publico/${TENANT_DEMO_SLUG}/solicitudes-matriculacion`)
      .set('Idempotency-Key', randomUUID())
      .send({ ...cuerpo, email: 'limite2@ejemplo.invalid' })
      .expect(429);
    expect(res.headers['content-type']).toContain('application/problem+json');
    expect(res.body.codigo).toBe('DEMASIADAS_SOLICITUDES');
    expect(res.headers['retry-after']).toBeDefined();
  });
});
