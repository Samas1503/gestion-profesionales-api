import './entorno-de-prueba';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { crearAppDePrueba } from '../../helpers';
import { PgliteDriver } from '../../../src/database/drivers/pglite.driver';
import { firmarTokenPortal } from '../../../src/modules/portal-paciente/services/token-portal.service';
import {
  contarNotificacionesOtp,
  DOC_INEXISTENTE,
  DOC_LUIS,
  DOC_MARTA,
  DOC_SIN_TEL,
  estadoTurno,
  huecosLibres,
  prepararEscenarioPortalPaciente,
  PROF_ANA,
  SCHEMA_DEMO,
  SLUG,
  TENANT_B_ID,
  TENANT_DEMO_ID,
  TOKEN_CONFIRMAR,
  TOKEN_INEXISTENTE,
  TOKEN_REPRO_OCUPADO,
  TOKEN_REPROGRAMAR,
  TOKEN_VENCIDO,
  TURNO_ACCION_CONFIRMAR,
  TURNO_ACCION_REPROGRAMAR,
  TURNO_CANCELAR,
  TURNO_LISTA,
  TURNO_LUIS,
  TURNO_REPROGRAMAR,
  ultimoCodigoOtp,
} from './escenario';

const SECRETO_PORTAL = 'test-portal-token-secret-ficticio';

let app: INestApplication;
let driver: PgliteDriver;
let cerrar: () => Promise<void>;
let tokenMarta: string;
let inicioTurnoLuis: string;
let finTurnoLuis: string;

const otp = (slug: string, cuerpo: object) =>
  request(app.getHttpServer()).post(`/v1/publico/${slug}/turnos/paciente/otp`).send(cuerpo);
const sesion = (slug: string, cuerpo: object) =>
  request(app.getHttpServer()).post(`/v1/publico/${slug}/turnos/paciente/sesion`).send(cuerpo);
const mios = (slug: string, token?: string) => {
  const r = request(app.getHttpServer()).get(`/v1/publico/${slug}/turnos/mios`);
  return token ? r.set('Authorization', `Bearer ${token}`) : r;
};
const accion = (slug: string, token: string, cuerpo?: object) =>
  request(app.getHttpServer())
    .post(`/v1/publico/${slug}/turnos/acciones/${token}`)
    .send(cuerpo ?? {});

function problemaSinVolatiles(body: Record<string, unknown>): Record<string, unknown> {
  const { requestId: _r, ...resto } = body;
  return resto;
}

async function tokenPara(documentoNumero: string): Promise<string> {
  await otp(SLUG, { documentoNumero }).expect(202);
  const codigo = await ultimoCodigoOtp(driver);
  expect(codigo).toMatch(/^\d{6}$/);
  const res = await sesion(SLUG, { documentoNumero, codigo }).expect(200);
  expect(res.body.tokenPortal).toEqual(expect.any(String));
  expect(new Date(res.body.expiraEn).getTime()).toBeGreaterThan(Date.now());
  return res.body.tokenPortal as string;
}

beforeAll(async () => {
  const { crearBaseDePrueba } = await import('../../helpers');
  const base = await crearBaseDePrueba();
  driver = base.driver;
  await prepararEscenarioPortalPaciente(driver);
  const prueba = await crearAppDePrueba({ driver });
  app = prueba.app;
  cerrar = prueba.cerrar;
  const filas = await driver.consultarComoAdministrador<{ inicio: string; fin: string }>(
    `select inicio, fin from "${SCHEMA_DEMO}".turnos where id = $1`,
    [TURNO_LUIS],
  );
  inicioTurnoLuis = new Date(filas[0].inicio).toISOString();
  finTurnoLuis = new Date(filas[0].fin).toISOString();
});

afterAll(async () => {
  await cerrar();
});

describe('POST /paciente/otp (HU-2.15)', () => {
  it('documento con teléfono: 202 y cuerpo vacío, encola el código por WhatsApp', async () => {
    const res = await otp(SLUG, { documentoNumero: DOC_MARTA }).expect(202);
    expect(res.body).toEqual({});
    expect(await contarNotificacionesOtp(driver)).toBe(1);
    expect(await ultimoCodigoOtp(driver)).toMatch(/^\d{6}$/);
  });

  it('documento sin teléfono o inexistente: misma 202 y mismo cuerpo (anti-enumeración), sin encolar', async () => {
    const referencia = await otp(SLUG, { documentoNumero: DOC_MARTA }).expect(202);
    const antes = await contarNotificacionesOtp(driver);
    for (const documentoNumero of [DOC_SIN_TEL, DOC_INEXISTENTE]) {
      const res = await otp(SLUG, { documentoNumero }).expect(202);
      expect(res.body).toEqual(referencia.body);
      expect(res.headers['content-type']).toBe(referencia.headers['content-type']);
    }
    expect(await contarNotificacionesOtp(driver)).toBe(antes);
  });

  it('documento tipo no-DNI también acepta (normalización RN-2.5)', async () => {
    await otp(SLUG, { documentoTipo: 'PASAPORTE', documentoNumero: 'AA123456' }).expect(202);
  });

  it('DNI con forma inválida → 400 (no revela existencia)', async () => {
    await otp(SLUG, { documentoNumero: 'abc' }).expect(400);
  });

  it('slug inexistente → 404 NO_ENCONTRADO', async () => {
    const res = await otp('slug-inexistente', { documentoNumero: DOC_MARTA }).expect(404);
    expect(res.body.codigo).toBe('NO_ENCONTRADO');
  });
});

describe('POST /paciente/sesion (HU-2.15)', () => {
  it('código incorrecto → 401 uniforme; tras 5 fallos el OTP queda invalidado', async () => {
    await otp(SLUG, { documentoNumero: DOC_MARTA }).expect(202);
    const codigo = await ultimoCodigoOtp(driver);
    const incorrecto = codigo === '000000' ? '000001' : '000000';
    for (let i = 0; i < 5; i += 1) {
      const res = await sesion(SLUG, { documentoNumero: DOC_MARTA, codigo: incorrecto }).expect(
        401,
      );
      expect(res.body.codigo).toBe('NO_AUTENTICADO');
    }
    // El código correcto ya no sirve: intentos >= 5 invalida la fila.
    await sesion(SLUG, { documentoNumero: DOC_MARTA, codigo: codigo! }).expect(401);
  });

  it('documento sin OTP y documento inexistente → mismo 401 que código incorrecto', async () => {
    await otp(SLUG, { documentoNumero: DOC_MARTA }).expect(202);
    const referencia = await sesion(SLUG, {
      documentoNumero: DOC_MARTA,
      codigo: '999999',
    }).expect(401);
    for (const documentoNumero of [DOC_SIN_TEL, DOC_INEXISTENTE]) {
      const res = await sesion(SLUG, { documentoNumero, codigo: '123456' }).expect(401);
      expect(problemaSinVolatiles(res.body)).toEqual(problemaSinVolatiles(referencia.body));
    }
  });

  it('código válido → token de portal de 30 minutos', async () => {
    tokenMarta = await tokenPara(DOC_MARTA);
    expect(tokenMarta.split('.')).toHaveLength(3);
  });

  it('un OTP consumido no sirve dos veces', async () => {
    await otp(SLUG, { documentoNumero: DOC_MARTA }).expect(202);
    const codigo = (await ultimoCodigoOtp(driver))!;
    await sesion(SLUG, { documentoNumero: DOC_MARTA, codigo }).expect(200);
    await sesion(SLUG, { documentoNumero: DOC_MARTA, codigo }).expect(401);
  });
});

describe('GET /mios (HU-2.16)', () => {
  beforeAll(async () => {
    tokenMarta = await tokenPara(DOC_MARTA);
  });

  it('lista solo los turnos futuros del documento del token, con campos mínimos', async () => {
    const res = await mios(SLUG, tokenMarta).expect(200);
    const ids = res.body.datos.map((t: { id: string }) => t.id);
    expect(ids).toContain(TURNO_LISTA);
    expect(ids).toContain(TURNO_CANCELAR);
    expect(ids).not.toContain(TURNO_LUIS); // de otro documento
    const item = res.body.datos.find((t: { id: string }) => t.id === TURNO_LISTA);
    expect(Object.keys(item).sort()).toEqual(['estado', 'fin', 'id', 'inicio', 'profesional']);
    expect(Object.keys(item.profesional).sort()).toEqual(['id', 'nombreCompleto']);
    expect(item.profesional.id).toBe(PROF_ANA);
  });

  it('el token de Luis ve los turnos de Luis, no los de Marta', async () => {
    const tokenLuis = firmarTokenPortal(SECRETO_PORTAL, {
      tenantId: TENANT_DEMO_ID,
      documentoTipo: 'DNI',
      documentoNumero: DOC_LUIS,
    }).token;
    const res = await mios(SLUG, tokenLuis).expect(200);
    const ids = res.body.datos.map((t: { id: string }) => t.id);
    expect(ids).toContain(TURNO_LUIS);
    expect(ids).not.toContain(TURNO_LISTA);
  });

  it('sin token, token malformado, vencido o de otro tenant → 401 uniforme', async () => {
    const casos = [
      () => mios(SLUG), // sin token
      () => mios(SLUG, 'no-es-token'),
      () =>
        mios(
          SLUG,
          firmarTokenPortal(
            SECRETO_PORTAL,
            { tenantId: TENANT_DEMO_ID, documentoTipo: 'DNI', documentoNumero: DOC_MARTA },
            -60, // vencido hace un minuto
          ).token,
        ),
      () =>
        mios(
          SLUG, // slug del tenant A, token firmado para el tenant B
          firmarTokenPortal(SECRETO_PORTAL, {
            tenantId: TENANT_B_ID,
            documentoTipo: 'DNI',
            documentoNumero: DOC_MARTA,
          }).token,
        ),
    ];
    const cuerpos: Record<string, unknown>[] = [];
    for (const hacer of casos) {
      const res = await hacer().expect(401);
      expect(res.body.codigo).toBe('NO_AUTENTICADO');
      cuerpos.push(problemaSinVolatiles(res.body));
    }
    for (const c of cuerpos) expect(c).toEqual(cuerpos[0]);
  });

  it('slug inexistente → 404 aunque el token sea válido', async () => {
    const res = await mios('slug-inexistente', tokenMarta).expect(404);
    expect(res.body.codigo).toBe('NO_ENCONTRADO');
  });
});

describe('POST /mios/:turnoId/cancelar (HU-2.17)', () => {
  it('turno propio → 200 cancelado; repetir → 422 TRANSICION_INVALIDA', async () => {
    const res = await request(app.getHttpServer())
      .post(`/v1/publico/${SLUG}/turnos/mios/${TURNO_CANCELAR}/cancelar`)
      .set('Authorization', `Bearer ${tokenMarta}`)
      .expect(200);
    expect(res.body.id).toBe(TURNO_CANCELAR);
    expect(res.body.estado).toBe('cancelado');
    expect(await estadoTurno(driver, TURNO_CANCELAR)).toBe('cancelado');

    const rep = await request(app.getHttpServer())
      .post(`/v1/publico/${SLUG}/turnos/mios/${TURNO_CANCELAR}/cancelar`)
      .set('Authorization', `Bearer ${tokenMarta}`)
      .expect(422);
    expect(rep.body.codigo).toBe('TRANSICION_INVALIDA');
  });

  it('turno de otro documento e inexistente → mismo 404 (pertenencia uniforme)', async () => {
    const inexistente = '43000000-0000-4000-8000-00000000ffff';
    const cuerpos: Record<string, unknown>[] = [];
    for (const id of [TURNO_LUIS, inexistente]) {
      const res = await request(app.getHttpServer())
        .post(`/v1/publico/${SLUG}/turnos/mios/${id}/cancelar`)
        .set('Authorization', `Bearer ${tokenMarta}`)
        .expect(404);
      expect(res.body.codigo).toBe('NO_ENCONTRADO');
      cuerpos.push(problemaSinVolatiles(res.body));
    }
    expect(cuerpos[1]).toEqual(cuerpos[0]);
  });
});

describe('POST /mios/:turnoId/reprogramar (HU-2.17)', () => {
  it('a un hueco libre exacto → 200 con inicio/fin nuevos y estado nuevo', async () => {
    const hueco = (await huecosLibres(driver))[0];
    const res = await request(app.getHttpServer())
      .post(`/v1/publico/${SLUG}/turnos/mios/${TURNO_REPROGRAMAR}/reprogramar`)
      .set('Authorization', `Bearer ${tokenMarta}`)
      .send({ inicio: hueco.inicio, fin: hueco.fin })
      .expect(200);
    expect(res.body.estado).toBe('nuevo');
    expect(res.body.inicio).toBe(hueco.inicio);
    expect(res.body.fin).toBe(hueco.fin);
  });

  it('a un hueco ocupado → 409 TURNO_SUPERPUESTO', async () => {
    const res = await request(app.getHttpServer())
      .post(`/v1/publico/${SLUG}/turnos/mios/${TURNO_REPROGRAMAR}/reprogramar`)
      .set('Authorization', `Bearer ${tokenMarta}`)
      .send({ inicio: inicioTurnoLuis, fin: finTurnoLuis })
      .expect(409);
    expect(res.body.codigo).toBe('TURNO_SUPERPUESTO');
  });

  it('fuera de la ventana de 15 días → 422 FUERA_DE_HORARIO', async () => {
    const inicio = new Date(Date.now() + 20 * 24 * 60 * 60 * 1000);
    const fin = new Date(inicio.getTime() + 30 * 60 * 1000);
    const res = await request(app.getHttpServer())
      .post(`/v1/publico/${SLUG}/turnos/mios/${TURNO_REPROGRAMAR}/reprogramar`)
      .set('Authorization', `Bearer ${tokenMarta}`)
      .send({ inicio: inicio.toISOString(), fin: fin.toISOString() })
      .expect(422);
    expect(res.body.codigo).toBe('FUERA_DE_HORARIO');
  });

  it('turno ajeno con hueco válido → 404 (la pertenencia se evalúa primero)', async () => {
    const hueco = (await huecosLibres(driver))[0];
    await request(app.getHttpServer())
      .post(`/v1/publico/${SLUG}/turnos/mios/${TURNO_LUIS}/reprogramar`)
      .set('Authorization', `Bearer ${tokenMarta}`)
      .send({ inicio: hueco.inicio, fin: hueco.fin })
      .expect(404);
  });
});

describe('POST /acciones/:token (HU-2.18/2.19)', () => {
  it('confirmar: consume el token y confirma; re-abrir → 200 con el estado actual', async () => {
    const res = await accion(SLUG, TOKEN_CONFIRMAR).expect(200);
    expect(res.body).toMatchObject({
      accion: 'confirmar',
      turnoId: TURNO_ACCION_CONFIRMAR,
      profesionalId: PROF_ANA,
      estado: 'confirmado',
    });
    expect(await estadoTurno(driver, TURNO_ACCION_CONFIRMAR)).toBe('confirmado');

    const relectura = await accion(SLUG, TOKEN_CONFIRMAR).expect(200);
    expect(relectura.body).toEqual(res.body);
  });

  it('reprogramar sin cuerpo: devuelve estado + profesionalId y NO consume el token', async () => {
    const info = await accion(SLUG, TOKEN_REPROGRAMAR).expect(200);
    expect(info.body).toMatchObject({
      accion: 'reprogramar',
      turnoId: TURNO_ACCION_REPROGRAMAR,
      profesionalId: PROF_ANA,
      estado: 'nuevo',
    });
    // Segunda consulta sin cuerpo: sigue sin consumirse.
    const info2 = await accion(SLUG, TOKEN_REPROGRAMAR).expect(200);
    expect(info2.body).toEqual(info.body);
  });

  it('reprogramar con cuerpo: aplica, consume y responde el estado resultante; re-uso → 200 idempotente', async () => {
    const hueco = (await huecosLibres(driver))[0];
    const res = await accion(SLUG, TOKEN_REPROGRAMAR, {
      inicio: hueco.inicio,
      fin: hueco.fin,
    }).expect(200);
    expect(res.body).toMatchObject({
      accion: 'reprogramar',
      turnoId: TURNO_ACCION_REPROGRAMAR,
      estado: 'nuevo',
      inicio: hueco.inicio,
      fin: hueco.fin,
    });
    // Re-apertura del mismo enlace (ya consumido): 200 con el estado, no re-aplica.
    const relectura = await accion(SLUG, TOKEN_REPROGRAMAR, {
      inicio: inicioTurnoLuis,
      fin: finTurnoLuis,
    }).expect(200);
    expect(relectura.body.inicio).toBe(hueco.inicio);
  });

  it('reprogramar con cuerpo a hueco ocupado → 409 TURNO_SUPERPUESTO y el token sigue vivo', async () => {
    const res = await accion(SLUG, TOKEN_REPRO_OCUPADO, {
      inicio: inicioTurnoLuis,
      fin: finTurnoLuis,
    }).expect(409);
    expect(res.body.codigo).toBe('TURNO_SUPERPUESTO');
    // El enlace no se consumió: la consulta sin cuerpo sigue devolviendo info.
    const info = await accion(SLUG, TOKEN_REPRO_OCUPADO).expect(200);
    expect(info.body.accion).toBe('reprogramar');
  });

  it('token inexistente y vencido → mismo 404 uniforme', async () => {
    const cuerpos: Record<string, unknown>[] = [];
    for (const token of [TOKEN_INEXISTENTE, TOKEN_VENCIDO]) {
      const res = await accion(SLUG, token).expect(404);
      expect(res.body.codigo).toBe('NO_ENCONTRADO');
      cuerpos.push(problemaSinVolatiles(res.body));
    }
    expect(cuerpos[1]).toEqual(cuerpos[0]);
  });

  it('slug inexistente → 404 NO_ENCONTRADO', async () => {
    const res = await accion('slug-inexistente', TOKEN_CONFIRMAR).expect(404);
    expect(res.body.codigo).toBe('NO_ENCONTRADO');
  });
});
