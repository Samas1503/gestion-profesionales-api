import './entorno-de-prueba';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { tokenDev } from '../../helpers';
import { PgliteDriver } from '../../../src/database/drivers/pglite.driver';
import { TENANT_DEMO_ID, TENANT_DEMO_SLUG } from '../../../src/modules/auth/drivers/usuarios-dev';
import { crearAppProfesionales, PROF_A1, SCHEMA_A } from './helpers-profesionales';

type Clave = Parameters<typeof tokenDev>[0];

let app: INestApplication;
let driver: PgliteDriver;
let cerrar: () => Promise<void>;

function como(clave: Clave) {
  return { Authorization: `Bearer ${tokenDev(clave)}` };
}

function enviar(texto: string, tipo = 'sugerencia') {
  return request(app.getHttpServer())
    .post('/v1/sugerencias')
    .set(como('profesional'))
    .send({ tipo, texto });
}

async function crearSugerencia(texto: string, tipo = 'sugerencia'): Promise<string> {
  const res = await enviar(texto, tipo).expect(201);
  return res.body.id as string;
}

async function auditoriaDominio(id: string | null, accion?: string) {
  return driver.consultarComoAdministrador<{
    accion: string;
    detalle: Record<string, unknown>;
    diff: unknown;
  }>(
    `select accion, detalle, diff from ${SCHEMA_A}.auditoria
     where origen = 'dominio' and recurso_tipo = 'sugerencia'
       and ($1::uuid is null or recurso_id = $1::uuid)
       and ($2::text is null or accion = $2)
     order by ocurrido_en, id`,
    [id, accion ?? null],
  );
}

beforeAll(async () => {
  const prueba = await crearAppProfesionales();
  app = prueba.app;
  driver = prueba.driver;
  cerrar = prueba.cerrar;
});

afterAll(async () => {
  await cerrar();
});

describe('HU-3Q.1, HU-3Q.2 y HU-3Q.8: envío identificado y validación', () => {
  it('crea en estado nueva con autor del contexto y audita sin copiar el texto', async () => {
    const texto = 'La circular ficticia llegó fuera de término para renovar documentación.';
    const res = await enviar(texto, 'queja').expect(201);
    expect(res.headers.location).toBe(`/v1/sugerencias/${res.body.id}`);
    expect(res.body).toMatchObject({
      tipo: 'queja',
      estado: 'nueva',
      texto,
      autor: { profesionalId: PROF_A1, nombreCompleto: 'Ana Ejemplo' },
      respuesta: null,
      respondidaEn: null,
      cerradaEn: null,
    });

    const fila = await driver.consultarComoAdministrador<{
      autor_profesional_id: string;
      estado: string;
    }>(`select autor_profesional_id, estado from ${SCHEMA_A}.sugerencias where id = $1::uuid`, [
      res.body.id,
    ]);
    expect(fila[0]).toEqual({ autor_profesional_id: PROF_A1, estado: 'nueva' });
    const auditoria = await auditoriaDominio(res.body.id, 'sugerencia.registrar');
    expect(auditoria).toHaveLength(1);
    expect(JSON.stringify(auditoria[0])).not.toContain(texto);
  });

  it('rechaza textos cortos, tipos inválidos y cualquier autor enviado en el cuerpo', async () => {
    await enviar('corto').expect(400);
    await enviar('Texto suficientemente largo', 'opinion').expect(400);
    await request(app.getHttpServer())
      .post('/v1/sugerencias')
      .set(como('profesional'))
      .send({
        tipo: 'sugerencia',
        texto: 'Texto suficientemente largo',
        autorProfesionalId: '00000000-0000-4000-8000-000000000999',
      })
      .expect(400);
  });

  it('paciente, roles administrativos y profesional sin legajo no envían; sin sesión da 401', async () => {
    const body = { tipo: 'sugerencia', texto: 'Texto suficientemente largo' };
    for (const rol of [
      'paciente',
      'tesoreria',
      'secretaria',
      'administrador-institucion',
    ] as const) {
      await request(app.getHttpServer())
        .post('/v1/sugerencias')
        .set(como(rol))
        .send(body)
        .expect(403);
    }
    const sinLegajo = await request(app.getHttpServer())
      .post('/v1/sugerencias')
      .set(como('profesional-sin-legajo'))
      .send(body)
      .expect(403);
    expect(sinLegajo.body.codigo).toBe('PROFESIONAL_NO_VINCULADO');
    await request(app.getHttpServer()).post('/v1/sugerencias').send(body).expect(401);
  });
});

describe('HU-3Q.3 y HU-3Q.4: lectura restringida, truncado y sin superficie pública', () => {
  it('lista solo para presidencia, trunca a 200 y no incluye el texto completo', async () => {
    const texto = `Preficio ficticio ${'x'.repeat(230)} suficientemente largo`;
    const id = await crearSugerencia(texto, 'sugerencia');
    const lista = await request(app.getHttpServer())
      .get('/v1/sugerencias?estado=nueva&tipo=sugerencia&limite=50')
      .set(como('presidencia'))
      .expect(200);
    const item = lista.body.datos.find((x: { id: string }) => x.id === id);
    expect(item).toBeTruthy();
    expect(item.extracto).toHaveLength(200);
    expect(item.extracto).toBe(texto.slice(0, 200));
    expect(item).not.toHaveProperty('texto');

    const detalle = await request(app.getHttpServer())
      .get(`/v1/sugerencias/${id}`)
      .set(como('presidencia'))
      .expect(200);
    expect(detalle.body.texto).toBe(texto);

    const lectura = await auditoriaDominio(null, 'sugerencia.leer');
    expect(lectura.length).toBeGreaterThan(0);
    expect(JSON.stringify(lectura)).not.toContain(texto);
  });

  it.each([
    'secretaria',
    'tesoreria',
    'administrador-institucion',
    'profesional',
    'paciente',
  ] as const)('%s no lee ni gestiona mientras PA-3.15 esté abierta', async (rol) => {
    const id = await crearSugerencia(`Texto de permiso ${rol} suficientemente largo`);
    await request(app.getHttpServer()).get('/v1/sugerencias').set(como(rol)).expect(403);
    await request(app.getHttpServer()).get(`/v1/sugerencias/${id}`).set(como(rol)).expect(403);
    await request(app.getHttpServer())
      .patch(`/v1/sugerencias/${id}`)
      .set(como(rol))
      .send({ estado: 'en_revision' })
      .expect(403);
  });

  it('las rutas públicas no exponen la sugerencia', async () => {
    const texto = 'Texto público prohibido suficientemente largo';
    await crearSugerencia(texto);
    for (const ruta of [
      `/v1/publico/${TENANT_DEMO_SLUG}/padron`,
      `/v1/publico/${TENANT_DEMO_SLUG}/profesionales`,
      `/v1/publico/${TENANT_DEMO_SLUG}/contenidos`,
    ]) {
      const res = await request(app.getHttpServer()).get(ruta);
      expect(JSON.stringify(res.body)).not.toContain(texto);
    }
    await request(app.getHttpServer())
      .get(`/v1/publico/${TENANT_DEMO_SLUG}/sugerencias`)
      .expect(404);
  });
});

describe('HU-3Q.5 y HU-3Q.6: gestión, respuesta, cierre y finalidad', () => {
  it('ejerce las transiciones válidas y rechaza las inválidas sin cambiar estado', async () => {
    const id = await crearSugerencia('Texto de gestión suficientemente largo', 'queja');
    await request(app.getHttpServer())
      .patch(`/v1/sugerencias/${id}`)
      .set(como('presidencia'))
      .send({})
      .expect(400);

    const directa = await request(app.getHttpServer())
      .patch(`/v1/sugerencias/${id}`)
      .set(como('presidencia'))
      .send({ estado: 'respondida', respuesta: 'Respuesta directa suficiente' })
      .expect(409);
    expect(directa.body.codigo).toBe('ESTADO_INVALIDO');

    const revision = await request(app.getHttpServer())
      .patch(`/v1/sugerencias/${id}`)
      .set(como('presidencia'))
      .send({ estado: 'en_revision' })
      .expect(200);
    expect(revision.body.estado).toBe('en_revision');

    await request(app.getHttpServer())
      .patch(`/v1/sugerencias/${id}`)
      .set(como('presidencia'))
      .send({ estado: 'respondida' })
      .expect(400);

    const respondida = await request(app.getHttpServer())
      .patch(`/v1/sugerencias/${id}`)
      .set(como('presidencia'))
      .send({ estado: 'respondida', respuesta: 'La circular ficticia se revisó con secretaría.' })
      .expect(200);
    expect(respondida.body).toMatchObject({
      estado: 'respondida',
      respuesta: 'La circular ficticia se revisó con secretaría.',
    });
    expect(respondida.body.respondidaEn).toBeTruthy();

    const cerrada = await request(app.getHttpServer())
      .patch(`/v1/sugerencias/${id}`)
      .set(como('presidencia'))
      .send({ estado: 'cerrada' })
      .expect(200);
    expect(cerrada.body.estado).toBe('cerrada');
    expect(cerrada.body.cerradaEn).toBeTruthy();

    const posterior = await request(app.getHttpServer())
      .patch(`/v1/sugerencias/${id}`)
      .set(como('presidencia'))
      .send({ respuesta: 'Respuesta posterior suficientemente larga' })
      .expect(409);
    expect(posterior.body.codigo).toBe('ESTADO_INVALIDO');

    const gestion = await auditoriaDominio(id, 'sugerencia.gestionar');
    expect(gestion.length).toBeGreaterThanOrEqual(3);
    expect(JSON.stringify(gestion)).not.toContain('La circular ficticia se revisó');
  });

  it('texto y tipo no son campos aceptados del PATCH', async () => {
    const original = 'Texto inmutable suficientemente largo';
    const id = await crearSugerencia(original);
    await request(app.getHttpServer())
      .patch(`/v1/sugerencias/${id}`)
      .set(como('presidencia'))
      .send({ texto: 'Texto alterado suficientemente largo' })
      .expect(400);
    await request(app.getHttpServer())
      .patch(`/v1/sugerencias/${id}`)
      .set(como('presidencia'))
      .send({ tipo: 'queja' })
      .expect(400);
    const detalle = await request(app.getHttpServer())
      .get(`/v1/sugerencias/${id}`)
      .set(como('presidencia'))
      .expect(200);
    expect(detalle.body.texto).toBe(original);
    expect(detalle.body.tipo).toBe('sugerencia');
  });
});

describe('HU-3Q.7 y RN-3Q.9: configuración de autor y borrado lógico', () => {
  it('mostrarAutor=false oculta la presentación sin borrar el autor persistido', async () => {
    await driver.consultarComoAdministrador(
      `update ${SCHEMA_A}.configuracion
       set datos = jsonb_set(
         jsonb_set(coalesce(datos,'{}'::jsonb), '{sugerencias}', coalesce(datos->'sugerencias','{}'::jsonb), true),
         '{sugerencias,mostrarAutor}', 'false'::jsonb, true
       )
       where tenant_id = $1::uuid`,
      [TENANT_DEMO_ID],
    );
    const configuracionAdmin = await driver.consultarComoAdministrador<{
      datos: string | { sugerencias?: { mostrarAutor?: boolean } };
    }>(`select datos from ${SCHEMA_A}.configuracion where tenant_id = $1::uuid`, [TENANT_DEMO_ID]);
    const datosConfig =
      typeof configuracionAdmin[0]?.datos === 'string'
        ? (JSON.parse(configuracionAdmin[0].datos) as {
            sugerencias?: { mostrarAutor?: boolean };
          })
        : configuracionAdmin[0]?.datos;
    expect(datosConfig?.sugerencias?.mostrarAutor).toBe(false);
    const configuracionApp = await driver.transaccion(
      {
        tenantId: TENANT_DEMO_ID,
        userId: '20000000-0000-4000-8000-000000000001',
        roles: ['presidencia'],
        profesionalId: null,
        verEliminados: false,
      },
      (trx) =>
        trx.query<{ valor: string | null }>(
          `select datos->'sugerencias'->>'mostrarAutor' as valor
           from configuracion where tenant_id = $1`,
          [TENANT_DEMO_ID],
        ),
    );
    expect(configuracionApp[0]?.valor).toBe('false');
    try {
      const id = await crearSugerencia('Texto con autor oculto suficientemente largo');
      const creacion = await request(app.getHttpServer())
        .get(`/v1/sugerencias/${id}`)
        .set(como('presidencia'))
        .expect(200);
      expect(creacion.body).not.toHaveProperty('autor');
      const fila = await driver.consultarComoAdministrador<{ autor_profesional_id: string }>(
        `select autor_profesional_id from ${SCHEMA_A}.sugerencias where id = $1::uuid`,
        [id],
      );
      expect(fila[0].autor_profesional_id).toBe(PROF_A1);
    } finally {
      await driver.consultarComoAdministrador(
        `update ${SCHEMA_A}.configuracion
         set datos = jsonb_set(
           jsonb_set(coalesce(datos,'{}'::jsonb), '{sugerencias}', coalesce(datos->'sugerencias','{}'::jsonb), true),
           '{sugerencias,mostrarAutor}', 'true'::jsonb, true
         )
         where tenant_id = $1::uuid`,
        [TENANT_DEMO_ID],
      );
    }
  });

  it('eliminar exige motivo, oculta la fila y restaurar la recupera', async () => {
    const id = await crearSugerencia('Texto borrable suficientemente largo');
    await request(app.getHttpServer())
      .delete(`/v1/sugerencias/${id}`)
      .set(como('presidencia'))
      .expect(400);
    await request(app.getHttpServer())
      .delete(`/v1/sugerencias/${id}?motivo=Contenido%20duplicado`)
      .set(como('presidencia'))
      .expect(204);
    await request(app.getHttpServer())
      .get(`/v1/sugerencias/${id}`)
      .set(como('presidencia'))
      .expect(404);

    const conEliminados = await request(app.getHttpServer())
      .get('/v1/sugerencias?incluirEliminados=true&limite=50')
      .set(como('presidencia'))
      .expect(200);
    expect(conEliminados.body.datos.some((x: { id: string }) => x.id === id)).toBe(true);

    const restaurada = await request(app.getHttpServer())
      .post(`/v1/sugerencias/${id}/restaurar`)
      .set(como('presidencia'))
      .expect(200);
    expect(restaurada.body.id).toBe(id);
    const auditoria = await auditoriaDominio(id);
    expect(auditoria.map((x) => x.accion)).toEqual(
      expect.arrayContaining(['sugerencia.eliminar', 'sugerencia.restaurar']),
    );
  });
});
