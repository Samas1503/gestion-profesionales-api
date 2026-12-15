import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { tokenDev } from '../../helpers';
import { PgliteDriver } from '../../../src/database/drivers/pglite.driver';
import { TENANT_DEMO_ID } from '../../../src/modules/auth/drivers/usuarios-dev';
import {
  crearAppProfesionales,
  PROF_A1,
  PROF_A2,
  SCHEMA_A,
  TIPO_CERTIFICADO,
  TIPO_IDENTIDAD,
} from './helpers-profesionales';

type Clave = Parameters<typeof tokenDev>[0];

const ARCHIVO_INICIAL = '81000000-0000-4000-8000-000000000001';
const ARCHIVO_CORREGIDO = '81000000-0000-4000-8000-000000000002';
const ARCHIVO_AJENO = '81000000-0000-4000-8000-000000000003';

let app: INestApplication;
let driver: PgliteDriver;
let cerrar: () => Promise<void>;

function como(clave: Clave) {
  return { Authorization: `Bearer ${tokenDev(clave)}` };
}

async function insertarArchivoLegajo(
  id: string,
  profesionalId: string,
  ruta: string,
): Promise<void> {
  await driver.consultarComoAdministrador(
    `insert into ${SCHEMA_A}.archivos(
       id,tenant_id,contexto,entidad_tipo,entidad_id,nombre_original,mime_type,extension,
       tamano_bytes,sha256,ruta_relativa,subido_por
     ) values (
       $1,$2,'documentos/legajo','profesional',$3,$4,'application/pdf','pdf',128,
       repeat('a',64),$5,null
     )`,
    [id, TENANT_DEMO_ID, profesionalId, `${ruta}.pdf`, `documentos/${ruta}.pdf`],
  );
}

beforeAll(async () => {
  const prueba = await crearAppProfesionales();
  app = prueba.app;
  driver = prueba.driver;
  cerrar = prueba.cerrar;
  await insertarArchivoLegajo(ARCHIVO_INICIAL, PROF_A1, 'propio-inicial');
  await insertarArchivoLegajo(ARCHIVO_CORREGIDO, PROF_A1, 'propio-corregido');
  await insertarArchivoLegajo(ARCHIVO_AJENO, PROF_A2, 'propio-ajeno');
});

afterAll(async () => {
  await cerrar();
});

describe('HU-1.17: presentación y re-presentación de documentos por el profesional', () => {
  it('el profesional presenta un documento propio en estado presentado y queda auditado', async () => {
    const res = await request(app.getHttpServer())
      .post('/v1/profesionales/yo/documentos')
      .set(como('profesional'))
      .send({ tipoDocumentoId: TIPO_CERTIFICADO, anio: 2026, archivoId: ARCHIVO_INICIAL })
      .expect(201);

    expect(res.headers.location).toBe(`/v1/profesionales/yo/documentos/${res.body.id}`);
    expect(res.body).toMatchObject({
      profesionalId: PROF_A1,
      tipoDocumento: { id: TIPO_CERTIFICADO },
      estado: 'presentado',
      anio: 2026,
    });
    expect(res.body.presentadoEn).toBeTruthy();

    const auditoria = await driver.consultarComoAdministrador<{ accion: string; detalle: unknown }>(
      `select accion, detalle from ${SCHEMA_A}.auditoria
       where accion = 'documento.presentar' and recurso_tipo = 'documento' and recurso_id = $1::uuid`,
      [res.body.id],
    );
    expect(auditoria).toHaveLength(1);
  });

  it('la unicidad activa por tipo y año se aplica también a la presentación propia', async () => {
    await request(app.getHttpServer())
      .post('/v1/profesionales/yo/documentos')
      .set(como('profesional'))
      .send({ tipoDocumentoId: TIPO_CERTIFICADO, anio: 2026 })
      .expect(409)
      .expect((res) => expect(res.body.codigo).toBe('DOCUMENTO_DUPLICADO'));
  });

  it('listar devuelve solo documentos del legajo vinculado', async () => {
    const res = await request(app.getHttpServer())
      .get('/v1/profesionales/yo/documentos?limite=50')
      .set(como('profesional'))
      .expect(200);
    expect(res.body.datos.length).toBeGreaterThan(0);
    expect(new Set(res.body.datos.map((d: { profesionalId: string }) => d.profesionalId))).toEqual(
      new Set([PROF_A1]),
    );
  });

  it('observado permite re-presentar con otro archivo y limpia la revisión anterior', async () => {
    const creado = await request(app.getHttpServer())
      .post('/v1/profesionales/yo/documentos')
      .set(como('profesional'))
      .send({ tipoDocumentoId: TIPO_IDENTIDAD, archivoId: ARCHIVO_INICIAL })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/v1/documentos/${creado.body.id}/observar`)
      .set(como('secretaria'))
      .send({ motivo: 'La imagen ficticia no se lee' })
      .expect(200);

    await request(app.getHttpServer())
      .patch(`/v1/profesionales/yo/documentos/${creado.body.id}`)
      .set(como('profesional'))
      .send({ archivoId: ARCHIVO_INICIAL })
      .expect(400);
    await request(app.getHttpServer())
      .patch(`/v1/profesionales/yo/documentos/${creado.body.id}`)
      .set(como('profesional'))
      .send({ archivoId: ARCHIVO_AJENO })
      .expect(422);

    const rePresentado = await request(app.getHttpServer())
      .patch(`/v1/profesionales/yo/documentos/${creado.body.id}`)
      .set(como('profesional'))
      .send({ archivoId: ARCHIVO_CORREGIDO })
      .expect(200);
    expect(rePresentado.body).toMatchObject({
      id: creado.body.id,
      estado: 'presentado',
      motivoRevision: null,
      revisadoEn: null,
    });
  });

  it('un documento aprobado no se puede re-presentar y un documento ajeno da 404', async () => {
    // El título aprobado inicial pertenece al mismo profesional, pero ya no está
    // en un estado corregible por re-presentación.
    const propio = await request(app.getHttpServer())
      .get('/v1/profesionales/yo/documentos?limite=50')
      .set(como('profesional'))
      .expect(200);
    const aprobado = propio.body.datos.find((d: { estado: string }) => d.estado === 'aprobado');
    expect(aprobado).toBeTruthy();
    await request(app.getHttpServer())
      .patch(`/v1/profesionales/yo/documentos/${aprobado.id}`)
      .set(como('profesional'))
      .send({ archivoId: ARCHIVO_CORREGIDO })
      .expect(409)
      .expect((res) => expect(res.body.codigo).toBe('TRANSICION_INVALIDA'));

    const ajeno = await driver.consultarComoAdministrador<{ id: string }>(
      `select id from ${SCHEMA_A}.documentos where profesional_id = $1::uuid limit 1`,
      [PROF_A2],
    );
    await request(app.getHttpServer())
      .patch(`/v1/profesionales/yo/documentos/${ajeno[0].id}`)
      .set(como('profesional'))
      .send({ archivoId: ARCHIVO_CORREGIDO })
      .expect(404);
  });

  it('staff no usa el endpoint propio y profesional sin legajo recibe PROFESIONAL_NO_VINCULADO', async () => {
    await request(app.getHttpServer())
      .post('/v1/profesionales/yo/documentos')
      .set(como('secretaria'))
      .send({ tipoDocumentoId: TIPO_CERTIFICADO })
      .expect(403);
    const res = await request(app.getHttpServer())
      .post('/v1/profesionales/yo/documentos')
      .set(como('profesional-sin-legajo'))
      .send({ tipoDocumentoId: TIPO_CERTIFICADO })
      .expect(403);
    expect(res.body.codigo).toBe('PROFESIONAL_NO_VINCULADO');
  });
});
