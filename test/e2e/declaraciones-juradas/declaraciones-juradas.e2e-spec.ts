import './entorno-de-prueba';
import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import {
  crearAppDePrueba,
  crearBaseDePrueba,
  insertarDatosAuthDePrueba,
  tokenDev,
} from '../../helpers';
import {
  TENANT_DEMO_ID,
  TENANT_DEMO_SLUG,
  USUARIOS_DEV,
} from '../../../src/modules/auth/drivers/usuarios-dev';
import { PgliteDriver } from '../../../src/database/drivers/pglite.driver';
import { nombreSchemaTenant } from '../../../src/database/provisionamiento/schema-nombre';

const SLUG = TENANT_DEMO_SLUG;
const PROFESIONAL_ID = '30000000-0000-4000-8000-000000000401';
const OTRO_PROFESIONAL_ID = '30000000-0000-4000-8000-000000000402';

let app: INestApplication;
let driver: PgliteDriver;
let cerrar: () => Promise<void>;
let schema: string;

beforeAll(async () => {
  const base = await crearBaseDePrueba();
  const prueba = await crearAppDePrueba({ driver: base.driver });
  app = prueba.app;
  driver = prueba.driver;
  cerrar = prueba.cerrar;
  await insertarDatosAuthDePrueba(driver);

  schema = nombreSchemaTenant(TENANT_DEMO_ID, TENANT_DEMO_SLUG);
  await driver.ejecutarComoAdministrador(
    `insert into ${schema}.profesionales(
       id, tenant_id, user_id, nombre_completo, matricula, estado_habilitacion, es_prueba
     ) values
       ('${PROFESIONAL_ID}', '${TENANT_DEMO_ID}', '${USUARIOS_DEV.profesional}',
        'Ana Ejemplo Ficticia', 'MP-FIC-401', 'habilitado', true),
       ('${OTRO_PROFESIONAL_ID}', '${TENANT_DEMO_ID}', null,
        'Bruno Ejemplo Ficticio', 'MP-FIC-402', 'habilitado', true)`,
  );
}, 120000);

afterAll(async () => {
  await cerrar();
});

function como(clave: keyof typeof USUARIOS_DEV, metodo: string, ruta: string) {
  return (request(app.getHttpServer()) as never as Record<string, (r: string) => request.Test>)
    [metodo](ruta)
    .set('Authorization', `Bearer ${tokenDev(clave)}`);
}

function presentacion(overrides: Record<string, unknown> = {}) {
  return {
    modalidad: 'ambos',
    detalle: 'Consultorio ficticio en Ciudad Ficticia, atención de ejemplo',
    aceptacion: true,
    ...overrides,
  };
}

describe('declaración jurada de atención e2e', () => {
  it('el profesional lee el texto vigente provisional claramente marcado', async () => {
    const res = await como('profesional', 'get', '/v1/declaraciones-juradas/texto').expect(200);
    expect(res.body.version).toBe(1);
    expect(res.body.vigente).toBe(true);
    expect(res.body.texto).toContain('TEXTO PROVISIONAL');
  });

  it('paciente y tesoreria no acceden al texto ni a las declaraciones', async () => {
    await como('paciente', 'get', '/v1/declaraciones-juradas/texto').expect(403);
    await como('tesoreria', 'get', '/v1/declaraciones-juradas').expect(403);
    await como('paciente', 'get', '/v1/declaraciones-juradas/yo').expect(403);
  });

  it('exige idempotencia y aceptación expresa, y rechaza datos incoherentes', async () => {
    // Sin Idempotency-Key: 428.
    await como('profesional', 'post', '/v1/declaraciones-juradas/yo')
      .send(presentacion())
      .expect(428);

    // Sin aceptación expresa (false o ausente): 400.
    const sinAceptacion = await como('profesional', 'post', '/v1/declaraciones-juradas/yo')
      .set('Idempotency-Key', randomUUID())
      .send(presentacion({ aceptacion: false }))
      .expect(400);
    expect(JSON.stringify(sinAceptacion.body)).toContain('aceptaci');

    // Incoherente: modalidad con consultorio sin detalle.
    const incoherente = await como('profesional', 'post', '/v1/declaraciones-juradas/yo')
      .set('Idempotency-Key', randomUUID())
      .send(presentacion({ modalidad: 'consultorio', detalle: null }))
      .expect(422);
    expect(incoherente.body.codigo).toBe('REGLA_DE_NEGOCIO');
  });

  it('presenta, reemplaza conservando historial y snapshot inmutable', async () => {
    // Primera presentación con la versión provisional (v1).
    const primera = await como('profesional', 'post', '/v1/declaraciones-juradas/yo')
      .set('Idempotency-Key', randomUUID())
      .send(presentacion())
      .expect(201);
    expect(primera.body.estado).toBe('vigente');
    expect(primera.body.modalidad).toBe('ambos');
    expect(primera.body.textoVersion).toBe(1);
    expect(primera.body.textoSnapshot).toContain('TEXTO PROVISIONAL');
    expect(primera.body.metodo).toBe('aceptacion_digital');
    expect(primera.body.evidencia).toBeDefined();
    expect(primera.body.aceptadaEn).toBeTruthy();

    // La repetición con la misma clave devuelve la misma declaración sin duplicar.
    const clave = randomUUID();
    const nueva1 = await como('profesional', 'post', '/v1/declaraciones-juradas/yo')
      .set('Idempotency-Key', clave)
      .send(presentacion({ modalidad: 'domicilio', detalle: null }))
      .expect(201);
    const repetida = await como('profesional', 'post', '/v1/declaraciones-juradas/yo')
      .set('Idempotency-Key', clave)
      .send(presentacion({ modalidad: 'domicilio', detalle: null }))
      .expect(201);
    expect(repetida.body.id).toBe(nueva1.body.id);

    // La primera quedó reemplazada y el historial conserva ambas.
    const historial = await como('profesional', 'get', '/v1/declaraciones-juradas/yo').expect(200);
    const ids = historial.body.datos.map((d: { id: string }) => d.id);
    expect(ids).toContain(primera.body.id);
    expect(ids).toContain(nueva1.body.id);
    const vieja = historial.body.datos.find((d: { id: string }) => d.id === primera.body.id);
    const vigente = historial.body.datos.find((d: { id: string }) => d.id === nueva1.body.id);
    expect(vieja.estado).toBe('reemplazada');
    expect(vigente.estado).toBe('vigente');
    // El snapshot de la vieja conserva el texto original aunque cambie la versión vigente.
    expect(vieja.textoSnapshot).toBe(primera.body.textoSnapshot);
  });

  it('una nueva versión del texto queda vigente y las firmas nuevas la usan', async () => {
    const textoNuevo = await como('presidencia', 'post', '/v1/declaraciones-juradas/textos')
      .set('Idempotency-Key', randomUUID())
      .send({
        texto:
          'Texto configurable ficticio de prueba para la versión dos de la declaración jurada de atención.',
      })
      .expect(201);
    expect(textoNuevo.body.version).toBe(2);
    expect(textoNuevo.body.vigente).toBe(true);

    const vigente = await como('profesional', 'get', '/v1/declaraciones-juradas/texto').expect(200);
    expect(vigente.body.version).toBe(2);

    const versiones = await como('presidencia', 'get', '/v1/declaraciones-juradas/textos').expect(
      200,
    );
    const v1 = versiones.body.datos.find((t: { version: number }) => t.version === 1);
    const v2 = versiones.body.datos.find((t: { version: number }) => t.version === 2);
    expect(v1.vigente).toBe(false);
    expect(v2.vigente).toBe(true);
    // El contenido de la v1 sigue intacto (inmutable).
    expect(v1.texto).toContain('TEXTO PROVISIONAL');

    // La nueva firma del profesional snapshottea la v2.
    const firmada = await como('profesional', 'post', '/v1/declaraciones-juradas/yo')
      .set('Idempotency-Key', randomUUID())
      .send(presentacion({ detalle: 'Consultorio ficticio actualizado de prueba' }))
      .expect(201);
    expect(firmada.body.textoVersion).toBe(2);
    expect(firmada.body.textoSnapshot).toContain('versión dos');

    // El historial conserva la firma anterior con su propio snapshot v1.
    const historial = await como('profesional', 'get', '/v1/declaraciones-juradas/yo').expect(200);
    const snapshots = historial.body.datos.map((d: { textoVersion: number }) => d.textoVersion);
    expect(snapshots).toContain(1);
    expect(snapshots).toContain(2);
  });

  it('directivos y administración listan y consultan; secretaria no gestiona textos', async () => {
    for (const rol of ['presidencia', 'secretaria', 'administrador-institucion'] as const) {
      const lista = await como(rol, 'get', '/v1/declaraciones-juradas').expect(200);
      expect(lista.body.datos.length).toBeGreaterThan(0);
    }

    const porProfesional = await como(
      'presidencia',
      'get',
      `/v1/declaraciones-juradas?profesionalId=${PROFESIONAL_ID}`,
    ).expect(200);
    expect(
      porProfesional.body.datos.every(
        (d: { profesionalId: string }) => d.profesionalId === PROFESIONAL_ID,
      ),
    ).toBe(true);

    const primera = porProfesional.body.datos[0];
    const detalle = await como(
      'secretaria',
      'get',
      `/v1/declaraciones-juradas/${primera.id}`,
    ).expect(200);
    expect(detalle.body.id).toBe(primera.id);

    // Inexistente o de otro tenant: 404 uniforme.
    await como('presidencia', 'get', `/v1/declaraciones-juradas/${randomUUID()}`).expect(404);

    // Secretaria no gestiona el texto configurable; tesoreria tampoco lo lee.
    await como('secretaria', 'post', '/v1/declaraciones-juradas/textos')
      .set('Idempotency-Key', randomUUID())
      .send({ texto: 'Texto ficticio que no debería crearse, solo para probar el rechazo.' })
      .expect(403);
    await como('secretaria', 'get', '/v1/declaraciones-juradas/textos').expect(403);
    await como('tesoreria', 'get', '/v1/declaraciones-juradas/texto').expect(403);
  });

  it('el profesional no ve declaraciones ajenas ni secretaria presenta por él', async () => {
    // El listado propio solo contiene sus declaraciones.
    const propias = await como('profesional', 'get', '/v1/declaraciones-juradas/yo').expect(200);
    expect(
      propias.body.datos.every(
        (d: { profesionalId: string }) => d.profesionalId === PROFESIONAL_ID,
      ),
    ).toBe(true);

    // El detalle por id admite el alcance propio: la propia responde 200 y la
    // ajena o inexistente el mismo 404 uniforme, sin revelar existencia.
    const alguna = propias.body.datos[0];
    const detallePropio = await como(
      'profesional',
      'get',
      `/v1/declaraciones-juradas/${alguna.id}`,
    ).expect(200);
    expect(detallePropio.body.id).toBe(alguna.id);
    expect(detallePropio.body.profesionalId).toBe(PROFESIONAL_ID);
    await como('profesional', 'get', `/v1/declaraciones-juradas/${randomUUID()}`).expect(404);

    // Secretaria no puede presentar declaraciones: el permiso es propio del profesional.
    await como('secretaria', 'post', '/v1/declaraciones-juradas/yo')
      .set('Idempotency-Key', randomUUID())
      .send(presentacion())
      .expect(403);
  });

  it('los endpoints públicos jamás exponen la declaración ni su detalle', async () => {
    const padron = await request(app.getHttpServer()).get(`/v1/publico/${SLUG}/padron`).expect(200);
    expect(padron.text).not.toContain('declaracion');
    expect(padron.text).not.toContain('modalidad');
    expect(padron.text).not.toContain('Consultorio ficticio');

    const perfiles = await request(app.getHttpServer())
      .get(`/v1/publico/${SLUG}/profesionales`)
      .expect(200);
    expect(perfiles.text).not.toContain('declaracion');
    expect(perfiles.text).not.toContain('modalidad');
    expect(perfiles.text).not.toContain('Consultorio ficticio');
  });

  it('las firmas quedan auditadas sin filtrar el detalle interno al diff', async () => {
    const filas = await driver.consultarComoAdministrador<{
      accion: string;
      diff: Record<string, unknown> | null;
    }>(
      `select accion, diff from ${schema}.auditoria
       where origen = 'dominio' and accion = 'declaracion_jurada.presentar'
       order by ocurrido_en`,
    );
    expect(filas.length).toBeGreaterThan(0);
    for (const fila of filas) {
      // El diff lista blanca solo admite modalidad/estado/textoVersion:
      // jamás el detalle interno ni la evidencia.
      expect(JSON.stringify(fila.diff)).not.toContain('Consultorio ficticio');
      expect(JSON.stringify(fila.diff)).not.toContain('userAgent');
    }
  });
});
