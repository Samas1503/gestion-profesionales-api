import './limites';
import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { tokenDev } from '../../helpers';
import { PgliteDriver } from '../../../src/database/drivers/pglite.driver';
import {
  crearAppTurnos,
  fechaTenant,
  PROF_A1,
  PROF_A4,
  SCHEMA_A,
  SLUG_A,
} from './entorno-de-prueba';
import { TENANT_DEMO_ID } from '../../../src/modules/auth/drivers/usuarios-dev';
import type { ClaveUsuarioDev } from '../../../src/modules/auth/drivers/usuarios-dev';

let app: INestApplication;
let driver: PgliteDriver;
let cerrar: () => Promise<void>;

type PacienteResumen = {
  id: string;
  nombreCompleto: string | null;
  documentoTipo: string;
  documentoNumero: string;
  telefonoContactoCargado: boolean;
  totalTurnos: number;
  ultimoTurnoEn: string | null;
  proximoTurnoEn: string | null;
};

const auth = (clave: ClaveUsuarioDev) => ({ Authorization: `Bearer ${tokenDev(clave)}` });
const basePublica = `/v1/publico/${SLUG_A}/turnos`;

async function huecosLibres(profesionalId = PROF_A1): Promise<{ inicio: string; fin: string }[]> {
  const res = await request(app.getHttpServer())
    .get(`${basePublica}/disponibilidad`)
    .query({ profesionalId, desde: fechaTenant(0), hasta: fechaTenant(4) })
    .expect(200);
  return res.body.huecos as { inicio: string; fin: string }[];
}

async function reservar(
  documentoNumero: string,
  nombreCompleto: string,
  profesionalId = PROF_A1,
  telefono?: string,
): Promise<string> {
  const [hueco] = await huecosLibres(profesionalId);
  const res = await request(app.getHttpServer())
    .post(basePublica)
    .set('Idempotency-Key', randomUUID())
    .send({
      profesionalId,
      documentoNumero,
      nombreCompleto,
      telefono,
      inicio: hueco.inicio,
      fin: hueco.fin,
    })
    .expect(201);
  return res.body.turnoId as string;
}

async function pacienteIdPorDocumento(documentoNumero: string): Promise<string> {
  const filas = await driver.consultarComoAdministrador<{ id: string }>(
    `select id from ${SCHEMA_A}.pacientes where documento_numero = $1`,
    [documentoNumero],
  );
  return filas[0].id;
}

async function insertarTurnoDirecto(
  pacienteId: string,
  estado: 'nuevo' | 'confirmado' | 'cancelado',
  inicio: string,
  fin: string,
): Promise<void> {
  await driver.consultarComoAdministrador(
    `insert into ${SCHEMA_A}.turnos(tenant_id, profesional_id, paciente_id, inicio, fin, estado, origen)
     values ($1,$2,$3,$4::timestamptz,$5::timestamptz,$6,'admin')`,
    [TENANT_DEMO_ID, PROF_A1, pacienteId, inicio, fin, estado],
  );
}

beforeAll(async () => {
  const prueba = await crearAppTurnos();
  app = prueba.app;
  driver = prueba.driver;
  cerrar = prueba.cerrar;

  await reservar('30111001', 'Ángeles Ñúñez', PROF_A1, '+540000000101');
  await reservar('30111001', 'Ángeles Ñúñez', PROF_A1, '+540000000101');
  await reservar('30111002', 'Bruno Ejemplo');
  await reservar('30111004', 'Alicia Ejemplo');
  await reservar('30111003', 'Carla Ajena', PROF_A4);

  const brunoId = await pacienteIdPorDocumento('30111002');
  await insertarTurnoDirecto(
    brunoId,
    'confirmado',
    '2020-01-06T12:00:00.000Z',
    '2020-01-06T12:30:00.000Z',
  );
  await insertarTurnoDirecto(
    brunoId,
    'cancelado',
    '2020-01-08T12:00:00.000Z',
    '2020-01-08T12:30:00.000Z',
  );
  await driver.consultarComoAdministrador(
    `insert into ${SCHEMA_A}.pacientes(tenant_id, documento_tipo, documento_numero, nombre_completo)
     values ($1,'DNI','30111099','Paciente Sin Turnos')`,
    [TENANT_DEMO_ID],
  );
  await driver.consultarComoAdministrador(
    `insert into ${SCHEMA_A}.pacientes(tenant_id, documento_tipo, documento_numero, nombre_completo)
     values ($1,'DNI','30111005',null)`,
    [TENANT_DEMO_ID],
  );
  const sinNombreId = await pacienteIdPorDocumento('30111005');
  await insertarTurnoDirecto(
    sinNombreId,
    'nuevo',
    '2099-02-01T12:00:00.000Z',
    '2099-02-01T12:30:00.000Z',
  );
}, 120000);

afterAll(async () => {
  await cerrar();
});

describe('GET /v1/pacientes (listado propio del profesional)', () => {
  it('devuelve solo pacientes con turnos del profesional, con el contrato exacto y agregados', async () => {
    const res = await request(app.getHttpServer())
      .get('/v1/pacientes')
      .set(auth('profesional'))
      .expect(200);

    expect(res.headers['cache-control']).toBe('no-store');
    const datos = res.body.datos as PacienteResumen[];
    expect(datos).toHaveLength(4);
    expect(datos.map((p) => p.documentoNumero).sort()).toEqual([
      '30111001',
      '30111002',
      '30111004',
      '30111005',
    ]);
    expect(datos.some((p) => p.documentoNumero === '30111003')).toBe(false);
    expect(datos.some((p) => p.documentoNumero === '30111099')).toBe(false);
    for (const paciente of datos) {
      expect(Object.keys(paciente).sort()).toEqual(
        [
          'id',
          'nombreCompleto',
          'documentoTipo',
          'documentoNumero',
          'telefonoContactoCargado',
          'totalTurnos',
          'ultimoTurnoEn',
          'proximoTurnoEn',
        ].sort(),
      );
      expect(paciente).not.toHaveProperty('telefono');
      expect(paciente).not.toHaveProperty('orden');
    }

    const angeles = datos.find((p) => p.documentoNumero === '30111001');
    expect(angeles).toMatchObject({
      nombreCompleto: 'Ángeles Ñúñez',
      documentoTipo: 'DNI',
      telefonoContactoCargado: true,
      totalTurnos: 2,
      ultimoTurnoEn: null,
    });
    expect(angeles?.proximoTurnoEn).toEqual(expect.any(String));

    const bruno = datos.find((p) => p.documentoNumero === '30111002');
    expect(bruno?.totalTurnos).toBe(3);
    expect(bruno?.ultimoTurnoEn).toBe('2020-01-06T12:00:00.000Z');
    expect(bruno?.proximoTurnoEn).toEqual(expect.any(String));

    const sinNombre = datos.find((p) => p.documentoNumero === '30111005');
    expect(sinNombre).toMatchObject({
      nombreCompleto: null,
      telefonoContactoCargado: false,
      totalTurnos: 1,
      ultimoTurnoEn: null,
      proximoTurnoEn: '2099-02-01T12:00:00.000Z',
    });
  });

  it('busca por nombre sin importar mayúsculas ni acentos', async () => {
    for (const q of ['angeles ñu', 'ÁNGELES NU', 'ñúñez']) {
      const res = await request(app.getHttpServer())
        .get('/v1/pacientes')
        .set(auth('profesional'))
        .query({ q })
        .expect(200);
      const datos = res.body.datos as PacienteResumen[];
      expect(datos).toHaveLength(1);
      expect(datos[0].documentoNumero).toBe('30111001');
    }
  });

  it('busca por documento aunque venga con puntos o espacios', async () => {
    for (const q of ['30111001', '30.111.001', '30 111 001']) {
      const res = await request(app.getHttpServer())
        .get('/v1/pacientes')
        .set(auth('profesional'))
        .query({ q })
        .expect(200);
      const datos = res.body.datos as PacienteResumen[];
      expect(datos).toHaveLength(1);
      expect(datos[0].documentoNumero).toBe('30111001');
    }
  });

  it('pagina por cursor sin duplicados ni saltos en orden alfabético estable', async () => {
    const vistos: PacienteResumen[] = [];
    let cursor: string | undefined;
    for (let pagina = 0; pagina < 4; pagina += 1) {
      const res = await request(app.getHttpServer())
        .get('/v1/pacientes')
        .set(auth('profesional'))
        .query({ limite: 1, ...(cursor ? { cursor } : {}) })
        .expect(200);
      vistos.push(...(res.body.datos as PacienteResumen[]));
      cursor = res.body.siguienteCursor as string | undefined;
    }
    expect(cursor ?? null).toBeNull();
    expect(vistos.map((p) => p.nombreCompleto)).toEqual([
      'Alicia Ejemplo',
      'Ángeles Ñúñez',
      'Bruno Ejemplo',
      null,
    ]);
    expect(vistos[3].documentoNumero).toBe('30111005');
    expect(new Set(vistos.map((p) => p.id)).size).toBe(4);
  });

  it('el cursor queda acotado al filtro q sin mezclar el resto del listado', async () => {
    const primera = await request(app.getHttpServer())
      .get('/v1/pacientes')
      .set(auth('profesional'))
      .query({ q: 'ejemplo', limite: 1 })
      .expect(200);
    expect((primera.body.datos as PacienteResumen[]).map((p) => p.documentoNumero)).toEqual([
      '30111004',
    ]);
    const segunda = await request(app.getHttpServer())
      .get('/v1/pacientes')
      .set(auth('profesional'))
      .query({ q: 'ejemplo', limite: 1, cursor: primera.body.siguienteCursor })
      .expect(200);
    expect((segunda.body.datos as PacienteResumen[]).map((p) => p.documentoNumero)).toEqual([
      '30111002',
    ]);
    expect(segunda.body.siguienteCursor).toBeNull();
  });

  it('un cursor inválido responde 400 SOLICITUD_INVALIDA', async () => {
    const res = await request(app.getHttpServer())
      .get('/v1/pacientes')
      .set(auth('profesional'))
      .query({ cursor: 'cursor-invalido' })
      .expect(400);
    expect(res.body.codigo).toBe('SOLICITUD_INVALIDA');
  });

  it('401 sin token y 403 SIN_PERMISO para roles administrativos o paciente', async () => {
    await request(app.getHttpServer()).get('/v1/pacientes').expect(401);
    for (const rol of [
      'presidencia',
      'secretaria',
      'tesoreria',
      'administrador-institucion',
      'paciente',
    ] as const) {
      const res = await request(app.getHttpServer())
        .get('/v1/pacientes')
        .set(auth(rol))
        .expect(403);
      expect(res.body.codigo).toBe('SIN_PERMISO');
    }
  });

  it('profesional sin legajo recibe 403 PROFESIONAL_NO_VINCULADO', async () => {
    const res = await request(app.getHttpServer())
      .get('/v1/pacientes')
      .set(auth('profesional-sin-legajo'))
      .expect(403);
    expect(res.body.codigo).toBe('PROFESIONAL_NO_VINCULADO');
  });

  it('el profesional del otro tenant no ve pacientes del tenant A', async () => {
    const res = await request(app.getHttpServer())
      .get('/v1/pacientes')
      .set(auth('profesional-b'))
      .expect(200);
    expect(res.body.datos).toEqual([]);
  });
});
