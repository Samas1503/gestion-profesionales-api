import './entorno-de-prueba';
import { INestApplication } from '@nestjs/common';
import { mkdtemp, rm, unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { crearAppDePrueba, tokenDev } from '../../helpers';
import {
  TENANT_DEMO_B_ID,
  TENANT_DEMO_ID,
  USUARIOS_DEV,
} from '../../../src/modules/auth/drivers/usuarios-dev';
import { PgliteDriver } from '../../../src/database/drivers/pglite.driver';
import { nombreSchemaTenant } from '../../../src/database/provisionamiento/schema-nombre';

const SLUG = 'colegio-podologos-jujuy';
const SLUG_B = 'colegio-demo-b';

// PNG de 1x1 ficticio, solo para ejercitar la subida y el streaming.
const PNG_1PX = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);
const PDF_FICTICIO = Buffer.from('%PDF-1.4 ficticio de prueba', 'utf8');

let app: INestApplication;
let driver: PgliteDriver;
let cerrar: () => Promise<void>;
let uploadsDir: string;

async function insertarUsuarioValidado(userId: string, tenantId: string, nombre: string) {
  await driver.ejecutarComoAdministrador(
    `insert into public.usuarios(id, auth_proveedor, nombre_visible, estado)
     values('${userId}', 'dev', '${nombre}', 'activo')
     on conflict (id) do nothing`,
  );
  await driver.ejecutarComoAdministrador(
    `insert into public.usuario_institucion(tenant_id, user_id, estado_validacion)
     values('${tenantId}', '${userId}', 'validado')
     on conflict (tenant_id, user_id) do nothing`,
  );
}

async function insertarContenido(
  id: string,
  e: { tipo: string; publicado: boolean; tenantId?: string },
) {
  await driver.ejecutarComoAdministrador(
    `insert into ${nombreSchemaTenant(e.tenantId ?? TENANT_DEMO_ID, e.tenantId ? SLUG_B : SLUG)}.contenidos
       (id, tenant_id, tipo, titulo, cuerpo, publicado, inicio, fin, abierto_otras_provincias)
     values ('${id}', '${e.tenantId ?? TENANT_DEMO_ID}', '${e.tipo}', 'Contenido ficticio ${e.tipo}', null, ${e.publicado}, '2099-01-01T09:00:00-03:00', null, false)`,
  );
}

beforeAll(async () => {
  uploadsDir = await mkdtemp(join(tmpdir(), 'uploads-portadas-'));
  const { crearBaseDePrueba } = await import('../../helpers');
  const { sincronizarPermisos } =
    await import('../../../src/modules/permisos/sincronizar-permisos');
  const base = await crearBaseDePrueba();
  await sincronizarPermisos(base.driver);
  const prueba = await crearAppDePrueba({
    driver: base.driver,
    env: { UPLOADS_DIR: uploadsDir },
  });
  app = prueba.app;
  driver = prueba.driver;
  cerrar = prueba.cerrar;
  const { insertarTenantFicticio, insertarMembresia } = await import('../../helpers');
  await insertarTenantFicticio(driver, { id: TENANT_DEMO_ID, slug: SLUG, nombre: 'Colegio Demo' });
  await insertarTenantFicticio(driver, {
    id: TENANT_DEMO_B_ID,
    slug: SLUG_B,
    nombre: 'Colegio Demo B',
  });
  let n = 0;
  for (const [userId, tenantId] of [
    [USUARIOS_DEV.presidencia, TENANT_DEMO_ID],
    [USUARIOS_DEV.secretaria, TENANT_DEMO_ID],
    [USUARIOS_DEV['administrador-institucion'], TENANT_DEMO_ID],
    [USUARIOS_DEV.profesional, TENANT_DEMO_ID],
    [USUARIOS_DEV['multi-tenant'], TENANT_DEMO_ID],
    [USUARIOS_DEV['secretaria-b'], TENANT_DEMO_B_ID],
  ] as const) {
    n += 1;
    await insertarUsuarioValidado(userId, tenantId, `Ana Ejemplo ${n}`);
  }
  for (const [userId, tenantId, rol] of [
    [USUARIOS_DEV.presidencia, TENANT_DEMO_ID, 'presidencia'],
    [USUARIOS_DEV.secretaria, TENANT_DEMO_ID, 'secretaria'],
    [USUARIOS_DEV['administrador-institucion'], TENANT_DEMO_ID, 'administrador_institucion'],
    [USUARIOS_DEV.profesional, TENANT_DEMO_ID, 'profesional'],
    [USUARIOS_DEV['multi-tenant'], TENANT_DEMO_ID, 'secretaria'],
    [USUARIOS_DEV['secretaria-b'], TENANT_DEMO_B_ID, 'secretaria'],
  ] as const) {
    await insertarMembresia(driver, { tenantId, userId, rol });
  }
}, 120000);

afterAll(async () => {
  await cerrar();
  await rm(uploadsDir, { recursive: true, force: true });
});

function admin(clave: keyof typeof USUARIOS_DEV, metodo: string, ruta: string) {
  return (request(app.getHttpServer()) as never as Record<string, (r: string) => request.Test>)
    [metodo](ruta)
    .set('Authorization', `Bearer ${tokenDev(clave)}`);
}

function subirPng(
  clave: keyof typeof USUARIOS_DEV,
  campos: Record<string, string>,
  archivo: Buffer = PNG_1PX,
  mime = 'image/png',
) {
  let peticion = admin(clave, 'post', '/v1/archivos').field('contexto', campos.contexto);
  for (const [k, v] of Object.entries(campos)) {
    if (k !== 'contexto') peticion = peticion.field(k, v);
  }
  return peticion.attach('archivo', archivo, { filename: 'portada.png', contentType: mime });
}

describe('portadas de contenidos', () => {
  const CURSO_PUB = '60000000-0000-4000-8000-000000000001';
  const EVENTO_PUB = '60000000-0000-4000-8000-000000000002';
  const CURSO_BORRADOR = '60000000-0000-4000-8000-000000000003';
  const AUTORIDAD_PUB = '60000000-0000-4000-8000-000000000004';
  const CURSO_B = '60000000-0000-4000-8000-00000000000b';
  const INEXISTENTE = '60000000-0000-4000-8000-0000000000ff';

  beforeAll(async () => {
    await insertarContenido(CURSO_PUB, { tipo: 'curso', publicado: true });
    await insertarContenido(EVENTO_PUB, { tipo: 'evento', publicado: true });
    await insertarContenido(CURSO_BORRADOR, { tipo: 'curso', publicado: false });
    await insertarContenido(AUTORIDAD_PUB, { tipo: 'autoridad', publicado: true });
    await insertarContenido(CURSO_B, {
      tipo: 'curso',
      publicado: true,
      tenantId: TENANT_DEMO_B_ID,
    });
  });

  describe('validación en POST /v1/archivos', () => {
    it('entidadTipo=contenido con entidadId inexistente responde 422', async () => {
      const res = await subirPng('secretaria', {
        contexto: 'contenidos/curso',
        entidadTipo: 'contenido',
        entidadId: INEXISTENTE,
      }).expect(422);
      expect(res.body.codigo).toBe('REFERENCIA_INVALIDA');
    });

    it('contexto contenidos/evento sobre un curso responde 422', async () => {
      const res = await subirPng('secretaria', {
        contexto: 'contenidos/evento',
        entidadTipo: 'contenido',
        entidadId: CURSO_PUB,
      }).expect(422);
      expect(res.body.codigo).toBe('REFERENCIA_INVALIDA');
    });

    it('entidadTipo=contenido con contexto ajeno responde 400', async () => {
      const res = await subirPng('secretaria', {
        contexto: 'usuarios/foto',
        entidadTipo: 'contenido',
        entidadId: CURSO_PUB,
      }).expect(400);
      expect(res.body.codigo).toBe('SOLICITUD_INVALIDA');
    });

    it('contenido eliminado responde 422', async () => {
      const eliminado = '60000000-0000-4000-8000-0000000000e1';
      await insertarContenido(eliminado, { tipo: 'curso', publicado: true });
      await admin('secretaria', 'delete', `/v1/contenidos/${eliminado}`).expect(204);
      const res = await subirPng('secretaria', {
        contexto: 'contenidos/curso',
        entidadTipo: 'contenido',
        entidadId: eliminado,
      }).expect(422);
      expect(res.body.codigo).toBe('REFERENCIA_INVALIDA');
    });

    it('profesional no puede subir a contextos contenidos/* (403)', async () => {
      await subirPng('profesional', {
        contexto: 'contenidos/curso',
        entidadTipo: 'contenido',
        entidadId: CURSO_PUB,
      }).expect(403);
    });
  });

  describe('portada en respuestas y endpoint público', () => {
    let archivoId: string;

    it('subida válida devuelve 201 y queda como portada en la vista admin', async () => {
      const res = await subirPng('secretaria', {
        contexto: 'contenidos/curso',
        entidadTipo: 'contenido',
        entidadId: CURSO_PUB,
      }).expect(201);
      archivoId = res.body.id;
      const detalle = await admin('secretaria', 'get', `/v1/contenidos/${CURSO_PUB}`).expect(200);
      expect(detalle.body.portada).toEqual({
        archivoId,
        urlContenido: `/v1/archivos/${archivoId}/contenido`,
      });
      const lista = await admin('secretaria', 'get', '/v1/contenidos?limite=100').expect(200);
      const fila = lista.body.datos.find((c: { id: string }) => c.id === CURSO_PUB);
      expect(fila.portada?.archivoId).toBe(archivoId);
    });

    it('la imagen más reciente gana como portada', async () => {
      const res = await subirPng('secretaria', {
        contexto: 'contenidos/curso',
        entidadTipo: 'contenido',
        entidadId: CURSO_PUB,
      }).expect(201);
      const detalle = await admin('secretaria', 'get', `/v1/contenidos/${CURSO_PUB}`).expect(200);
      expect(detalle.body.portada?.archivoId).toBe(res.body.id);
      archivoId = res.body.id;
    });

    it('el detalle y la lista públicos exponen portadaUrl y sirven los bytes', async () => {
      const detalle = await request(app.getHttpServer())
        .get(`/v1/publico/${SLUG}/contenidos/${CURSO_PUB}`)
        .expect(200);
      expect(detalle.body.portadaUrl).toBe(`/v1/publico/${SLUG}/contenidos/${CURSO_PUB}/portada`);
      const lista = await request(app.getHttpServer())
        .get(`/v1/publico/${SLUG}/contenidos?limite=100`)
        .expect(200);
      const fila = lista.body.datos.find((c: { id: string }) => c.id === CURSO_PUB);
      expect(fila.portadaUrl).toBe(detalle.body.portadaUrl);

      const binario = await request(app.getHttpServer())
        .get(`/v1/publico/${SLUG}/contenidos/${CURSO_PUB}/portada`)
        .responseType('blob')
        .expect(200);
      expect(binario.headers['content-type']).toBe('image/png');
      expect(Number(binario.headers['content-length'])).toBe(PNG_1PX.length);
      expect(binario.headers['cache-control']).toBe('public, max-age=300');
      expect(binario.headers['x-content-type-options']).toBe('nosniff');
      expect(binario.headers['content-disposition']).toBe('inline');
      expect(binario.body.equals(PNG_1PX)).toBe(true);
    });

    it('un archivo no imagen no cuenta como portada (portadaUrl null y 404)', async () => {
      await admin('secretaria', 'post', '/v1/archivos')
        .field('contexto', 'contenidos/evento')
        .field('entidadTipo', 'contenido')
        .field('entidadId', EVENTO_PUB)
        .attach('archivo', PDF_FICTICIO, {
          filename: 'programa.pdf',
          contentType: 'application/pdf',
        })
        .expect(201);
      const detalle = await request(app.getHttpServer())
        .get(`/v1/publico/${SLUG}/contenidos/${EVENTO_PUB}`)
        .expect(200);
      expect(detalle.body.portadaUrl).toBeNull();
      await request(app.getHttpServer())
        .get(`/v1/publico/${SLUG}/contenidos/${EVENTO_PUB}/portada`)
        .expect(404);
    });

    it('borrador con imagen responde 404 uniforme en la portada pública', async () => {
      await subirPng('secretaria', {
        contexto: 'contenidos/curso',
        entidadTipo: 'contenido',
        entidadId: CURSO_BORRADOR,
      }).expect(201);
      const r1 = await request(app.getHttpServer())
        .get(`/v1/publico/${SLUG}/contenidos/${CURSO_BORRADOR}/portada`)
        .expect(404);
      const r2 = await request(app.getHttpServer())
        .get(`/v1/publico/${SLUG}/contenidos/${INEXISTENTE}/portada`)
        .expect(404);
      const { requestId: _a, instance: _i1, ...resto1 } = r1.body;
      const { requestId: _b, instance: _i2, ...resto2 } = r2.body;
      expect(resto2).toEqual(resto1);
      expect(resto1.codigo).toBe('NO_ENCONTRADO');
    });

    it('metadata sin objeto físico responde 404 de dominio, no 500', async () => {
      const res = await subirPng('secretaria', {
        contexto: 'contenidos/curso',
        entidadTipo: 'contenido',
        entidadId: CURSO_PUB,
      }).expect(201);
      const schema = nombreSchemaTenant(TENANT_DEMO_ID, SLUG);
      const filas = await driver.consultarComoAdministrador<{ ruta_relativa: string }>(
        `select ruta_relativa from ${schema}.archivos where id = $1`,
        [res.body.id],
      );
      expect(filas).toHaveLength(1);
      await unlink(join(uploadsDir, filas[0].ruta_relativa));

      const respuesta = await admin(
        'secretaria',
        'get',
        `/v1/archivos/${res.body.id}/contenido`,
      ).expect(404);
      expect(respuesta.body.codigo).toBe('NO_ENCONTRADO');
    });

    it('el contenido eliminado deja de servir su portada (404)', async () => {
      const id = '60000000-0000-4000-8000-0000000000e2';
      await insertarContenido(id, { tipo: 'evento', publicado: true });
      await subirPng('secretaria', {
        contexto: 'contenidos/evento',
        entidadTipo: 'contenido',
        entidadId: id,
      }).expect(201);
      await request(app.getHttpServer())
        .get(`/v1/publico/${SLUG}/contenidos/${id}/portada`)
        .expect(200);
      await admin('secretaria', 'delete', `/v1/contenidos/${id}`).expect(204);
      await request(app.getHttpServer())
        .get(`/v1/publico/${SLUG}/contenidos/${id}/portada`)
        .expect(404);
    });

    it('una autoridad publicada no sirve portada (404 aunque tuviera imagen general)', async () => {
      const detalle = await request(app.getHttpServer())
        .get(`/v1/publico/${SLUG}/contenidos/${AUTORIDAD_PUB}`)
        .expect(200);
      expect(detalle.body.portadaUrl).toBeNull();
      await request(app.getHttpServer())
        .get(`/v1/publico/${SLUG}/contenidos/${AUTORIDAD_PUB}/portada`)
        .expect(404);
    });

    it('la portada de otro tenant no se ve por el slug (IDOR → 404)', async () => {
      // CURSO_B pertenece al tenant B y está publicado; pedirlo por el slug A da 404.
      const r1 = await request(app.getHttpServer())
        .get(`/v1/publico/${SLUG}/contenidos/${CURSO_B}/portada`)
        .expect(404);
      const r2 = await request(app.getHttpServer())
        .get(`/v1/publico/${SLUG}/contenidos/${INEXISTENTE}/portada`)
        .expect(404);
      const { requestId: _a, instance: _i1, ...resto1 } = r1.body;
      const { requestId: _b, instance: _i2, ...resto2 } = r2.body;
      expect(resto2).toEqual(resto1);
    });

    it('contenidoId malformado responde 400', async () => {
      await request(app.getHttpServer())
        .get(`/v1/publico/${SLUG}/contenidos/no-es-uuid/portada`)
        .expect(400);
    });
  });
});
