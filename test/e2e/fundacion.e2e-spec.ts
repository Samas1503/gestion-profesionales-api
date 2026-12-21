import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { crearAppDePrueba, insertarDatosAuthDePrueba, tokenDev } from '../helpers';

describe('fundación e2e', () => {
  let app: INestApplication;
  let cerrar: () => Promise<void>;

  beforeAll(async () => {
    const prueba = await crearAppDePrueba();
    app = prueba.app;
    cerrar = prueba.cerrar;
    await insertarDatosAuthDePrueba(prueba.driver);
  });

  afterAll(async () => {
    await cerrar();
  });

  it('GET /health responde 200 sin token', async () => {
    await request(app.getHttpServer())
      .get('/health')
      .expect(200)
      .expect({ status: 'ok', service: 'gestion-profesionales-api' });
  });

  it('una ruta autenticada sin token responde 401 problem+json', async () => {
    const res = await request(app.getHttpServer()).get('/v1/profesionales').expect(401);
    expect(res.headers['content-type']).toContain('application/problem+json');
    expect(res.body.codigo).toBe('NO_AUTENTICADO');
    expect(res.body.requestId).toMatch(/^[0-9a-f-]{36}$/);
    expect(res.headers['x-request-id']).toBe(res.body.requestId);
  });

  it('conserva un X-Request-Id UUID v4 y reemplaza uno inválido', async () => {
    const valido = '30000000-0000-4000-8000-000000000001';
    const res = await request(app.getHttpServer())
      .get('/health')
      .set('X-Request-Id', valido)
      .expect(200);
    expect(res.headers['x-request-id']).toBe(valido);
    const invalido = await request(app.getHttpServer())
      .get('/health')
      .set('X-Request-Id', 'no-es-uuid')
      .expect(200);
    expect(invalido.headers['x-request-id']).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
  });

  it('token dev válido llega hasta RolesGuard y deny-by-default responde 403', async () => {
    // Una ruta stub de etapa futura niega a cualquier rol (sin permiso declarado):
    // es el deny-by-default canónico. /v1/turnos ya no sirve: secretaria lee agendas.
    const res = await request(app.getHttpServer())
      .get('/v1/finanzas/movimientos')
      .set('Authorization', `Bearer ${tokenDev('secretaria')}`)
      .expect(403);
    expect(res.body.codigo).toBe('SIN_PERMISO');
  });

  it('multi-tenant sin X-Tenant-Slug responde 400 TENANT_REQUERIDO', async () => {
    const res = await request(app.getHttpServer())
      .get('/v1/finanzas/movimientos')
      .set('Authorization', `Bearer ${tokenDev('multi-tenant')}`)
      .expect(400);
    expect(res.body.codigo).toBe('TENANT_REQUERIDO');
  });

  it('multi-tenant con selector válido pasa autenticación y llega a deny-by-default', async () => {
    const res = await request(app.getHttpServer())
      .get('/v1/finanzas/movimientos')
      .set('Authorization', `Bearer ${tokenDev('multi-tenant')}`)
      .set('X-Tenant-Slug', 'colegio-demo-b')
      .expect(403);
    expect(res.body.codigo).toBe('SIN_PERMISO');
  });
});
