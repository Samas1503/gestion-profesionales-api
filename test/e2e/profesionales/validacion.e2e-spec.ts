import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { tokenDev } from '../../helpers';
import { crearAppProfesionales, PROF_A1 } from './helpers-profesionales';

let app: INestApplication;
let cerrar: () => Promise<void>;

function como(clave: Parameters<typeof tokenDev>[0]) {
  return { Authorization: `Bearer ${tokenDev(clave)}` };
}

beforeAll(async () => {
  const prueba = await crearAppProfesionales();
  app = prueba.app;
  cerrar = prueba.cerrar;
});

afterAll(async () => {
  await cerrar();
});

function altaCon(cambios: Record<string, unknown>): Record<string, unknown> {
  return { nombreCompleto: 'Ana Ejemplo', matricula: 'MP-0300', ...cambios };
}

describe('validaciones de entrada del módulo profesionales', () => {
  it.each([
    ['objeto anidado en datos', altaCon({ datos: { externo: { interno: 1 } } })],
    ['datos como array', altaCon({ datos: ['x'] })],
    ['datos nulo', altaCon({ datos: null })],
    ['datosPersonales nulo', altaCon({ datosPersonales: null })],
    ['datosPersonales como array', altaCon({ datosPersonales: [] })],
    ['especialidades en el alta', altaCon({ especialidades: ['Podología general'] })],
    ['estadoHabilitacion nulo', altaCon({ estadoHabilitacion: null })],
    [
      '51 claves en datos',
      altaCon({
        datos: Object.fromEntries(Array.from({ length: 51 }, (_, i) => [`c${i}`, i])),
      }),
    ],
    ['datos de más de 16 kB', altaCon({ datos: { texto: 'x'.repeat(17 * 1024) } })],
    ['clave reservada con prefijo _', altaCon({ datos: { _origen: 'importador' } })],
    ['DNI inválido', altaCon({ datosPersonales: { dni: 'abc' } })],
    ['fotoUrl http fuera de localhost', altaCon({ fotoUrl: 'http://ejemplo.invalid/foto.jpg' })],
    ['fotoUrl mal formada', altaCon({ fotoUrl: 'no-es-url' })],
    ['lugarAtencion de más de 300 caracteres', altaCon({ lugarAtencion: 'x'.repeat(301) })],
    ['matrícula con caracteres no permitidos', altaCon({ matricula: 'MP 0001' })],
    ['sin nombreCompleto y sin el par nombre/apellido', { nombre: 'Ana', matricula: 'MP-0300' }],
  ])('%s responde 400', async (_nombre, body) => {
    const res = await request(app.getHttpServer())
      .post('/v1/profesionales')
      .set(como('secretaria'))
      .send(body)
      .expect(400);
    expect(res.body.codigo).toBe('SOLICITUD_INVALIDA');
  });

  it('acepta http://localhost fuera de producción', async () => {
    await request(app.getHttpServer())
      .post('/v1/profesionales')
      .set(como('secretaria'))
      .send(altaCon({ matricula: 'MP-0301', fotoUrl: 'http://localhost:3000/foto.jpg' }))
      .expect(201);
  });

  it('PATCH vacío responde 400', async () => {
    const res = await request(app.getHttpServer())
      .patch(`/v1/profesionales/${PROF_A1}`)
      .set(como('secretaria'))
      .send({})
      .expect(400);
    expect(res.body.codigo).toBe('SOLICITUD_INVALIDA');
  });

  it('PATCH con especialidades responde 400: la carga queda diferida a la etapa 9', async () => {
    const res = await request(app.getHttpServer())
      .patch(`/v1/profesionales/${PROF_A1}`)
      .set(como('secretaria'))
      .send({ especialidades: ['Podología general'] })
      .expect(400);
    expect(res.body.codigo).toBe('SOLICITUD_INVALIDA');
  });

  it('q de un carácter responde 400', async () => {
    await request(app.getHttpServer())
      .get('/v1/profesionales?q=a')
      .set(como('secretaria'))
      .expect(400);
  });

  it('cursor alterado responde 400', async () => {
    const res = await request(app.getHttpServer())
      .get('/v1/profesionales?cursor=cursor-alterado')
      .set(como('secretaria'))
      .expect(400);
    expect(res.body.codigo).toBe('SOLICITUD_INVALIDA');
  });

  it('profesionalId que no es UUID responde 400', async () => {
    await request(app.getHttpServer())
      .get('/v1/profesionales/no-es-uuid')
      .set(como('secretaria'))
      .expect(400);
  });

  it('un id inexistente responde 404 uniforme', async () => {
    const res = await request(app.getHttpServer())
      .get('/v1/profesionales/30000000-0000-4000-8000-000000009999')
      .set(como('secretaria'))
      .expect(404);
    expect(res.body.codigo).toBe('NO_ENCONTRADO');
  });
});
