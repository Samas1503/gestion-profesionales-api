import './env-body-chico';
import { INestApplication, Logger } from '@nestjs/common';
import request from 'supertest';
import { crearAppDePrueba, tokenDev } from '../../helpers';

describe('pipeline HTTP: CORS, helmet, body y logs', () => {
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

  describe('CORS (RN-0.24, RN-0.37)', () => {
    it('permite el origen exacto http://localhost:3000', async () => {
      const res = await request(app.getHttpServer())
        .get('/health')
        .set('Origin', 'http://localhost:3000')
        .expect(200);
      expect(res.headers['access-control-allow-origin']).toBe('http://localhost:3000');
    });

    it('no emite Access-Control-Allow-Origin para un origen ajeno', async () => {
      const res = await request(app.getHttpServer())
        .get('/health')
        .set('Origin', 'https://sitio-ajeno.ejemplo.invalid')
        .expect(200);
      expect(res.headers['access-control-allow-origin']).toBeUndefined();
    });

    it('preflight responde max-age 600 y los headers declarados', async () => {
      const res = await request(app.getHttpServer())
        .options('/health')
        .set('Origin', 'http://localhost:3000')
        .set('Access-Control-Request-Method', 'GET');
      expect(res.headers['access-control-max-age']).toBe('600');
      expect(res.headers['access-control-allow-headers']).toContain('Idempotency-Key');
      expect(res.headers['access-control-allow-headers']).toContain('X-Tenant-Slug');
      expect(res.headers['access-control-allow-methods']).toContain('PATCH');
      expect(res.headers['access-control-allow-credentials']).toBeUndefined();
    });
  });

  describe('helmet (RN-0.36)', () => {
    it('emite CSP restrictiva, noSniff y Referrer-Policy, sin x-powered-by', async () => {
      const res = await request(app.getHttpServer()).get('/health').expect(200);
      expect(res.headers['content-security-policy']).toContain("default-src 'none'");
      expect(res.headers['content-security-policy']).toContain("frame-ancestors 'none'");
      expect(res.headers['x-content-type-options']).toBe('nosniff');
      expect(res.headers['referrer-policy']).toBe('no-referrer');
      expect(res.headers['x-powered-by']).toBeUndefined();
      // HSTS solo en producción: en test no debe aparecer.
      expect(res.headers['strict-transport-security']).toBeUndefined();
    });
  });

  describe('límite de body y content-type (RN-0.25)', () => {
    it('body mayor al límite responde 413 problem+json', async () => {
      const cuerpoGrande = { datos: 'x'.repeat(2048) };
      const res = await request(app.getHttpServer())
        .post('/v1/profesionales')
        .set('Content-Type', 'application/json')
        .send(cuerpoGrande)
        .expect(413);
      expect(res.headers['content-type']).toContain('application/problem+json');
      expect(res.body.codigo).toBe('CUERPO_DEMASIADO_GRANDE');
    });

    it('POST con content-type text/plain y cuerpo responde 415 problem+json', async () => {
      const res = await request(app.getHttpServer())
        .post('/v1/profesionales')
        .set('Content-Type', 'text/plain')
        .send('texto plano')
        .expect(415);
      expect(res.headers['content-type']).toContain('application/problem+json');
      expect(res.body.codigo).toBe('TIPO_DE_CONTENIDO_NO_SOPORTADO');
    });

    it('POST con application/json válido no recibe 415', async () => {
      const res = await request(app.getHttpServer())
        .post('/v1/profesionales')
        .set('Content-Type', 'application/json')
        .send({});
      expect(res.status).not.toBe(415);
    });
  });

  describe('log JSON por request (RN-0.20)', () => {
    it('una request con un token en la ruta no lo registra', async () => {
      const tokenEnRuta = 'token-secreto-123456789abcdef';
      const espia = jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
      try {
        await request(app.getHttpServer())
          .get(`/v1/profesionales/${tokenEnRuta}`)
          .set('Authorization', `Bearer ${tokenDev('secretaria')}`);
        const lineas = espia.mock.calls
          .map((args) => args.map((x) => String(x)).join(' '))
          .filter((linea) => linea.includes('"metodo"'));
        expect(lineas.length).toBeGreaterThan(0);
        for (const linea of lineas) {
          expect(linea).not.toContain(tokenEnRuta);
          const parsed = JSON.parse(linea.slice(linea.indexOf('{')));
          expect(parsed).toHaveProperty('metodo');
          expect(parsed).toHaveProperty('ruta');
          expect(parsed).toHaveProperty('status');
          expect(parsed).toHaveProperty('duracionMs');
          expect(parsed).toHaveProperty('requestId');
        }
      } finally {
        espia.mockRestore();
      }
    });
  });
});
