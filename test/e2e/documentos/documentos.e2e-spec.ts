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

async function crearDocumento(
  profesionalId: string,
  tipoDocumentoId: string,
  anio = 2026,
): Promise<string> {
  const res = await request(app.getHttpServer())
    .post('/v1/documentos')
    .set(como('secretaria'))
    .send({ profesionalId, tipoDocumentoId, anio })
    .expect(201);
  return res.body.id as string;
}

describe('HU-1.5 y RN-1.18: presentación de documentos', () => {
  it('tesorería registra una presentación y recibe 201 en estado presentado', async () => {
    const res = await request(app.getHttpServer())
      .post('/v1/documentos')
      .set(como('tesoreria'))
      .send({ profesionalId: PROF_A2, tipoDocumentoId: TIPO_CERTIFICADO, anio: 2026 })
      .expect(201);
    expect(res.body.estado).toBe('presentado');
    expect(res.body.presentadoEn).toBeTruthy();
    expect(res.body.tipoDocumento).toMatchObject({
      id: TIPO_CERTIFICADO,
      codigo: 'certificado_antecedentes',
    });
    expect(res.headers.location).toBe(`/v1/documentos/${res.body.id}`);
  });

  it('el alta del personal no acepta un estado en el cuerpo', async () => {
    const res = await request(app.getHttpServer())
      .post('/v1/documentos')
      .set(como('tesoreria'))
      .send({
        profesionalId: PROF_A2,
        tipoDocumentoId: TIPO_CERTIFICADO,
        estado: 'aprobado',
        anio: 2020,
      })
      .expect(400);
    expect(res.body.codigo).toBe('SOLICITUD_INVALIDA');
  });

  it('repetir tipo y año con una fila activa responde 409 DOCUMENTO_DUPLICADO', async () => {
    const res = await request(app.getHttpServer())
      .post('/v1/documentos')
      .set(como('tesoreria'))
      .send({ profesionalId: PROF_A1, tipoDocumentoId: TIPO_TITULO, anio: 2025 })
      .expect(409);
    expect(res.body.codigo).toBe('DOCUMENTO_DUPLICADO');
  });

  it('un documento activo en otro año no choca', async () => {
    await request(app.getHttpServer())
      .post('/v1/documentos')
      .set(como('tesoreria'))
      .send({ profesionalId: PROF_A1, tipoDocumentoId: TIPO_TITULO, anio: 2024 })
      .expect(201);
  });

  it('un rechazado no bloquea una nueva presentación del mismo tipo y año', async () => {
    const rechazado = await crearDocumento(PROF_A1, TIPO_IDENTIDAD, 2025);
    await request(app.getHttpServer())
      .post(`/v1/documentos/${rechazado}/rechazar`)
      .set(como('secretaria'))
      .send({ motivo: 'Archivo ilegible de prueba' })
      .expect(200);

    await request(app.getHttpServer())
      .post('/v1/documentos')
      .set(como('secretaria'))
      .send({ profesionalId: PROF_A1, tipoDocumentoId: TIPO_IDENTIDAD, anio: 2025 })
      .expect(201);
  });

  it('profesional o tipo de otro tenant responden 422 REFERENCIA_INVALIDA', async () => {
    for (const body of [
      { profesionalId: PROF_B1, tipoDocumentoId: TIPO_TITULO, anio: 2026 },
      { profesionalId: PROF_A1, tipoDocumentoId: TIPO_B_TITULO, anio: 2026 },
    ]) {
      const res = await request(app.getHttpServer())
        .post('/v1/documentos')
        .set(como('secretaria'))
        .send(body)
        .expect(422);
      expect(res.body.codigo).toBe('REFERENCIA_INVALIDA');
    }
  });

  it('profesional o tipo inexistentes responden 422 REFERENCIA_INVALIDA', async () => {
    for (const body of [
      {
        profesionalId: '31000000-0000-4000-8000-00000000ffff',
        tipoDocumentoId: TIPO_TITULO,
        anio: 2026,
      },
      {
        profesionalId: PROF_A1,
        tipoDocumentoId: '41000000-0000-4000-8000-00000000ffff',
        anio: 2026,
      },
    ]) {
      await request(app.getHttpServer())
        .post('/v1/documentos')
        .set(como('secretaria'))
        .send(body)
        .expect(422);
    }
  });

  it.each([1999, ANIO_ACTUAL + 2])('anio %i fuera de rango responde 400', async (anio) => {
    await request(app.getHttpServer())
      .post('/v1/documentos')
      .set(como('secretaria'))
      .send({ profesionalId: PROF_A1, tipoDocumentoId: TIPO_CERTIFICADO, anio })
      .expect(400);
  });

  it.each([2000, ANIO_ACTUAL + 1])('anio %i en el borde del rango es válido', async (anio) => {
    await request(app.getHttpServer())
      .post('/v1/documentos')
      .set(como('secretaria'))
      .send({ profesionalId: PROF_A2, tipoDocumentoId: TIPO_CERTIFICADO, anio })
      .expect(201);
  });
});

describe('listado y corrección administrativa de metadatos', () => {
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

  it('filtra por estado y anio de la presentación', async () => {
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

  it('PATCH cambia anio y presentadoEn sin tocar el estado', async () => {
    const res = await request(app.getHttpServer())
      .patch(`/v1/documentos/${DOC_A1_TITULO}`)
      .set(como('tesoreria'))
      .send({ anio: 2025, presentadoEn: '2025-05-10T12:00:00Z' })
      .expect(200);
    expect(res.body.estado).toBe('presentado');
    expect(res.body.presentadoEn).toContain('2025-05-10T12:00:00');
  });

  it('PATCH no acepta estado ni un cuerpo vacío', async () => {
    await request(app.getHttpServer())
      .patch(`/v1/documentos/${DOC_A1_TITULO}`)
      .set(como('tesoreria'))
      .send({ estado: 'aprobado' })
      .expect(400);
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
      .send({ anio: 2025 })
      .expect(404);
  });

  it('PATCH que duplica tipo y año activo responde 409 DOCUMENTO_DUPLICADO', async () => {
    const creado = await crearDocumento(PROF_A2, TIPO_TITULO, 2026);
    const res = await request(app.getHttpServer())
      .patch(`/v1/documentos/${creado}`)
      .set(como('tesoreria'))
      .send({ anio: 2025 })
      .expect(409);
    expect(res.body.codigo).toBe('DOCUMENTO_DUPLICADO');
  });

  it('presentar y editar metadatos auditan solo la lista blanca de documento', async () => {
    const creado = await crearDocumento(PROF_A1, TIPO_CERTIFICADO, 2026);
    await request(app.getHttpServer())
      .patch(`/v1/documentos/${creado}`)
      .set(como('secretaria'))
      .send({ presentadoEn: '2026-02-01T12:00:00Z' })
      .expect(200);

    const filas = await driver.consultarComoAdministrador<{
      accion: string;
      diff: Record<string, { antes: unknown; despues: unknown }> | null;
    }>(
      `select accion, diff from ${SCHEMA_A}.auditoria
       where origen = 'dominio' and recurso_tipo = 'documento' and recurso_id = $1
       order by ocurrido_en`,
      [creado],
    );
    expect(filas.map((f) => f.accion)).toEqual(['documento.presentar', 'documento.actualizar']);
    for (const fila of filas) {
      if (!fila.diff) continue;
      for (const clave of Object.keys(fila.diff)) {
        expect(['estado', 'anio', 'tipoDocumentoId']).toContain(clave);
      }
    }
  });
});

describe('HU-1.17: revisión del documento', () => {
  it('observar exige motivo, registra el motivo y actualiza revisadoEn', async () => {
    const id = await crearDocumento(PROF_A1, TIPO_CERTIFICADO, 2024);
    await request(app.getHttpServer())
      .post(`/v1/documentos/${id}/observar`)
      .set(como('secretaria'))
      .send({})
      .expect(400);

    const res = await request(app.getHttpServer())
      .post(`/v1/documentos/${id}/observar`)
      .set(como('secretaria'))
      .send({ motivo: 'Falta firma ficticia' })
      .expect(200);
    expect(res.body).toMatchObject({ estado: 'observado', motivoRevision: 'Falta firma ficticia' });
    expect(res.body.revisadoEn).toBeTruthy();
  });

  it('aprobar un presentado lo deja aprobado y repetir aprobar es idempotente', async () => {
    const id = await crearDocumento(PROF_A2, TIPO_CERTIFICADO, 2021);
    const aprobado = await request(app.getHttpServer())
      .post(`/v1/documentos/${id}/aprobar`)
      .set(como('presidencia'))
      .expect(200);
    expect(aprobado.body.estado).toBe('aprobado');
    const repetido = await request(app.getHttpServer())
      .post(`/v1/documentos/${id}/aprobar`)
      .set(como('presidencia'))
      .expect(200);
    expect(repetido.body).toMatchObject({ id, estado: 'aprobado' });
  });

  it('observar y rechazar no se aplican a observado/rechazado, pero sí a un aprobado', async () => {
    const id = await crearDocumento(PROF_A2, TIPO_CERTIFICADO, 2022);
    await request(app.getHttpServer())
      .post(`/v1/documentos/${id}/rechazar`)
      .set(como('secretaria'))
      .send({ motivo: 'No corresponde al legajo de prueba' })
      .expect(200);
    const transicion = await request(app.getHttpServer())
      .post(`/v1/documentos/${id}/observar`)
      .set(como('secretaria'))
      .send({ motivo: 'Intento inválido' })
      .expect(409);
    expect(transicion.body.codigo).toBe('TRANSICION_INVALIDA');

    const otro = await crearDocumento(PROF_A2, TIPO_CERTIFICADO, 2023);
    await request(app.getHttpServer())
      .post(`/v1/documentos/${otro}/aprobar`)
      .set(como('secretaria'))
      .expect(200);
    const observado = await request(app.getHttpServer())
      .post(`/v1/documentos/${otro}/observar`)
      .set(como('secretaria'))
      .send({ motivo: 'Se detectó una corrección posterior' })
      .expect(200);
    expect(observado.body.estado).toBe('observado');
  });

  it('tesorería no revisa aunque sí registra y lee documentos', async () => {
    const id = await crearDocumento(PROF_A2, TIPO_CERTIFICADO, 2025);
    await request(app.getHttpServer())
      .post(`/v1/documentos/${id}/aprobar`)
      .set(como('tesoreria'))
      .expect(403);
  });

  it('aprobar, observar y rechazar quedan auditados con estados pero sin motivo', async () => {
    const id = await crearDocumento(PROF_A1, TIPO_CERTIFICADO, 2020);
    await request(app.getHttpServer())
      .post(`/v1/documentos/${id}/aprobar`)
      .set(como('secretaria'))
      .expect(200);
    await request(app.getHttpServer())
      .post(`/v1/documentos/${id}/observar`)
      .set(como('secretaria'))
      .send({ motivo: 'Motivo ficticio' })
      .expect(200);

    const filas = await driver.consultarComoAdministrador<{
      accion: string;
      diff: Record<string, unknown> | null;
      detalle: Record<string, unknown> | null;
    }>(
      `select accion, diff, detalle from ${SCHEMA_A}.auditoria
       where origen = 'dominio' and recurso_tipo = 'documento' and recurso_id = $1
       order by ocurrido_en`,
      [id],
    );
    expect(filas.map((f) => f.accion)).toEqual([
      'documento.presentar',
      'documento.aprobar',
      'documento.observar',
    ]);
    expect(JSON.stringify(filas)).not.toContain('Motivo ficticio');
  });
});
