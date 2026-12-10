import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PgliteDriver } from '../../../src/database/drivers/pglite.driver';
import { tokenDev } from '../../helpers';
import {
  crearAppDocumentos,
  DOC_A1_TITULO,
  PROF_A1,
  PROF_A2,
  PROF_B1,
  SCHEMA_A,
  TIPO_B_TITULO,
  TIPO_CERTIFICADO,
  TIPO_IDENTIDAD,
  TIPO_TITULO,
} from './helpers-documentos';

type Clave = Parameters<typeof tokenDev>[0];

function como(clave: Clave) {
  return { Authorization: `Bearer ${tokenDev(clave)}` };
}

let app: INestApplication;
let cerrar: () => Promise<void>;
let driver: PgliteDriver;

beforeAll(async () => {
  const prueba = await crearAppDocumentos();
  app = prueba.app;
  cerrar = prueba.cerrar;
  driver = prueba.driver;
});

afterAll(async () => {
  await cerrar();
});

const ANIO_ACTUAL = new Date().getFullYear();

describe('HU-1.5: documento presentado', () => {
  it('tesorería registra un presentado y recibe 201 con presentadoEn completado', async () => {
    const res = await request(app.getHttpServer())
      .post('/v1/documentos')
      .set(como('tesoreria'))
      .send({
        profesionalId: PROF_A2,
        tipoDocumentoId: TIPO_CERTIFICADO,
        estado: 'presentado',
        anio: 2026,
      })
      .expect(201);
    expect(res.body.estado).toBe('presentado');
    expect(res.body.presentadoEn).toBeTruthy();
    expect(res.body.tipoDocumento).toMatchObject({
      id: TIPO_CERTIFICADO,
      codigo: 'certificado_antecedentes',
    });
    expect(res.headers.location).toBe(`/v1/documentos/${res.body.id}`);
  });

  it('repetir el mismo tipo y año presentado responde 409 DOCUMENTO_DUPLICADO', async () => {
    const res = await request(app.getHttpServer())
      .post('/v1/documentos')
      .set(como('tesoreria'))
      .send({
        profesionalId: PROF_A1,
        tipoDocumentoId: TIPO_TITULO,
        estado: 'presentado',
        anio: 2025,
      })
      .expect(409);
    expect(res.body.codigo).toBe('DOCUMENTO_DUPLICADO');
  });

  it('el mismo tipo en otro año responde 201', async () => {
    await request(app.getHttpServer())
      .post('/v1/documentos')
      .set(como('tesoreria'))
      .send({
        profesionalId: PROF_A1,
        tipoDocumentoId: TIPO_TITULO,
        estado: 'presentado',
        anio: 2024,
      })
      .expect(201);
  });

  it('una fila faltante del mismo tipo y año no choca con el presentado', async () => {
    // A1 ya tiene identidad faltante 2025: registrar el presentado 2025 es válido.
    await request(app.getHttpServer())
      .post('/v1/documentos')
      .set(como('secretaria'))
      .send({
        profesionalId: PROF_A1,
        tipoDocumentoId: TIPO_IDENTIDAD,
        estado: 'presentado',
        anio: 2025,
      })
      .expect(201);
  });

  it('profesional de otro tenant responde 422 REFERENCIA_INVALIDA', async () => {
    const res = await request(app.getHttpServer())
      .post('/v1/documentos')
      .set(como('secretaria'))
      .send({
        profesionalId: PROF_B1,
        tipoDocumentoId: TIPO_TITULO,
        estado: 'presentado',
        anio: 2026,
      })
      .expect(422);
    expect(res.body.codigo).toBe('REFERENCIA_INVALIDA');
  });

  it('tipo de otro tenant responde 422 REFERENCIA_INVALIDA', async () => {
    const res = await request(app.getHttpServer())
      .post('/v1/documentos')
      .set(como('secretaria'))
      .send({
        profesionalId: PROF_A1,
        tipoDocumentoId: TIPO_B_TITULO,
        estado: 'presentado',
        anio: 2026,
      })
      .expect(422);
    expect(res.body.codigo).toBe('REFERENCIA_INVALIDA');
  });

  it('profesional o tipo inexistentes responden 422 REFERENCIA_INVALIDA', async () => {
    await request(app.getHttpServer())
      .post('/v1/documentos')
      .set(como('secretaria'))
      .send({
        profesionalId: '31000000-0000-4000-8000-00000000ffff',
        tipoDocumentoId: TIPO_TITULO,
        estado: 'faltante',
        anio: 2026,
      })
      .expect(422);
    await request(app.getHttpServer())
      .post('/v1/documentos')
      .set(como('secretaria'))
      .send({
        profesionalId: PROF_A1,
        tipoDocumentoId: '41000000-0000-4000-8000-00000000ffff',
        estado: 'faltante',
        anio: 2026,
      })
      .expect(422);
  });

  it.each([1999, ANIO_ACTUAL + 2])('anio %i fuera de rango responde 400', async (anio) => {
    await request(app.getHttpServer())
      .post('/v1/documentos')
      .set(como('secretaria'))
      .send({
        profesionalId: PROF_A1,
        tipoDocumentoId: TIPO_CERTIFICADO,
        estado: 'faltante',
        anio,
      })
      .expect(400);
  });

  it.each([2000, ANIO_ACTUAL + 1])('anio %i en el borde del rango es válido', async (anio) => {
    // Un faltante no choca con el índice de presentados, así que ambos pasan.
    await request(app.getHttpServer())
      .post('/v1/documentos')
      .set(como('secretaria'))
      .send({
        profesionalId: PROF_A2,
        tipoDocumentoId: TIPO_CERTIFICADO,
        estado: 'faltante',
        anio,
      })
      .expect(201);
  });
});

describe('listado y edición de documentos', () => {
  it('GET /v1/documentos lista con tipoDocumento embebido y filtra', async () => {
    const res = await request(app.getHttpServer())
      .get(`/v1/documentos?profesionalId=${PROF_A1}&tipoDocumentoId=${TIPO_TITULO}`)
      .set(como('presidencia'))
      .expect(200);
    expect(res.headers['cache-control']).toContain('no-store');
    expect(res.body.datos.length).toBeGreaterThan(0);
    for (const doc of res.body.datos) {
      expect(doc.profesionalId).toBe(PROF_A1);
      expect(doc.tipoDocumento.id).toBe(TIPO_TITULO);
      expect(Object.keys(doc.tipoDocumento).sort()).toEqual(['codigo', 'id', 'nombre']);
    }
  });

  it('filtra por estado y anio', async () => {
    const res = await request(app.getHttpServer())
      .get('/v1/documentos?estado=presentado&anio=2025')
      .set(como('tesoreria'))
      .expect(200);
    expect(res.body.datos.length).toBeGreaterThan(0);
    for (const doc of res.body.datos) {
      expect(doc.estado).toBe('presentado');
      expect(doc.anio).toBe(2025);
    }
  });

  it('PATCH cambia estado, anio y presentadoEn', async () => {
    const res = await request(app.getHttpServer())
      .patch(`/v1/documentos/${DOC_A1_TITULO}`)
      .set(como('tesoreria'))
      .send({ anio: 2025, presentadoEn: '2025-05-10T12:00:00Z' })
      .expect(200);
    expect(res.body.presentadoEn).toContain('2025-05-10T12:00:00');
  });

  it('PATCH sin ningún campo responde 400', async () => {
    await request(app.getHttpServer())
      .patch(`/v1/documentos/${DOC_A1_TITULO}`)
      .set(como('tesoreria'))
      .send({})
      .expect(400);
  });

  it('PATCH a un documento inexistente responde 404', async () => {
    await request(app.getHttpServer())
      .patch('/v1/documentos/51000000-0000-4000-8000-00000000ffff')
      .set(como('tesoreria'))
      .send({ estado: 'faltante' })
      .expect(404);
  });

  it('PATCH que duplica tipo y año presentado responde 409 DOCUMENTO_DUPLICADO', async () => {
    // A2 tiene título presentado 2025; crear otro presentado 2024 y moverlo a 2025 choca.
    const creado = await request(app.getHttpServer())
      .post('/v1/documentos')
      .set(como('tesoreria'))
      .send({
        profesionalId: PROF_A2,
        tipoDocumentoId: TIPO_TITULO,
        estado: 'presentado',
        anio: 2026,
      })
      .expect(201);
    const res = await request(app.getHttpServer())
      .patch(`/v1/documentos/${creado.body.id}`)
      .set(como('tesoreria'))
      .send({ anio: 2025 })
      .expect(409);
    expect(res.body.codigo).toBe('DOCUMENTO_DUPLICADO');
  });

  it('el alta y la edición dejan filas de auditoría de dominio con antes y después', async () => {
    const creado = await request(app.getHttpServer())
      .post('/v1/documentos')
      .set(como('secretaria'))
      .send({
        profesionalId: PROF_A1,
        tipoDocumentoId: TIPO_CERTIFICADO,
        estado: 'faltante',
        anio: 2026,
      })
      .expect(201);
    await request(app.getHttpServer())
      .patch(`/v1/documentos/${creado.body.id}`)
      .set(como('secretaria'))
      .send({ estado: 'presentado' })
      .expect(200);

    const filas = await driver.consultarComoAdministrador<{
      accion: string;
      diff: Record<string, { antes: unknown; despues: unknown }> | null;
    }>(
      `select accion, diff from ${SCHEMA_A}.auditoria
       where origen = 'dominio' and recurso_tipo = 'documento' and recurso_id = $1
       order by ocurrido_en`,
      [creado.body.id],
    );
    expect(filas.map((f) => f.accion)).toEqual(['documento.crear', 'documento.actualizar']);
    expect(filas[1].diff?.estado).toEqual({ antes: 'faltante', despues: 'presentado' });
    // La lista blanca de auditoría de documento solo admite estado y anio.
    for (const fila of filas) {
      if (!fila.diff) continue;
      for (const clave of Object.keys(fila.diff)) expect(['estado', 'anio']).toContain(clave);
    }
  });
});
