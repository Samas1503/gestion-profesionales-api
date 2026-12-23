import './limites';
import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { tokenDev } from '../../helpers';
import { PgliteDriver } from '../../../src/database/drivers/pglite.driver';
import { crearAppTurnos, PROF_A1, SCHEMA_A } from './entorno-de-prueba';
import {
  TENANT_DEMO_ID,
  USUARIOS_DEV,
  type ClaveUsuarioDev,
} from '../../../src/modules/auth/drivers/usuarios-dev';

let app: INestApplication;
let driver: PgliteDriver;
let cerrar: () => Promise<void>;

type Turno = {
  id: string;
  inicio: string;
  fin: string;
  estado: string;
  origen: string;
  profesionalId: string;
  paciente: {
    id: string;
    nombreCompleto: string | null;
    documentoTipo: string;
    documentoNumero: string;
  };
  telefonoContactoCargado: boolean;
  fueraDeHorario: boolean;
};

const auth = (clave: ClaveUsuarioDev) => ({ Authorization: `Bearer ${tokenDev(clave)}` });

function intervaloFuturo(
  dias: number,
  horaUtc: number,
  minutoUtc = 0,
  duracionMinutos = 30,
): { inicio: string; fin: string } {
  const inicio = new Date(Date.now() + dias * 24 * 60 * 60 * 1000);
  inicio.setUTCHours(horaUtc, minutoUtc, 0, 0);
  const fin = new Date(inicio.getTime() + duracionMinutos * 60 * 1000);
  return { inicio: inicio.toISOString(), fin: fin.toISOString() };
}

function cuerpoManual(
  documentoNumero: string,
  intervalo: { inicio: string; fin: string },
  extra: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    documentoNumero,
    nombreCompleto: 'Paciente Manual',
    inicio: intervalo.inicio,
    fin: intervalo.fin,
    ...extra,
  };
}

function crearManual(cuerpo: Record<string, unknown>, clave: ClaveUsuarioDev = 'profesional') {
  return request(app.getHttpServer()).post('/v1/turnos').set(auth(clave)).send(cuerpo);
}

async function contarTurnosEn(inicio: string): Promise<number> {
  const filas = await driver.consultarComoAdministrador<{ total: number }>(
    `select count(*)::int as total from ${SCHEMA_A}.turnos
      where profesional_id = $1 and inicio = $2::timestamptz and eliminado_en is null`,
    [PROF_A1, inicio],
  );
  return filas[0].total;
}

let turnoSemilla: Turno;
const intervaloSemilla = intervaloFuturo(3, 12);

beforeAll(async () => {
  const prueba = await crearAppTurnos();
  app = prueba.app;
  driver = prueba.driver;
  cerrar = prueba.cerrar;

  // Conexión mínima ficticia: alcanza para probar que el alta manual pasa por
  // el mismo trigger de outbox de Calendar que el resto de las escrituras.
  await driver.consultarComoAdministrador(
    `insert into ${SCHEMA_A}.conexiones_calendario(
       tenant_id, user_id, profesional_id, estado, google_calendar_id, conectada_en
     ) values ($1,$2,$3,'conectada','cal-manual-ejemplo', now())`,
    [TENANT_DEMO_ID, USUARIOS_DEV.profesional, PROF_A1],
  );
  const res = await crearManual(
    cuerpoManual('30.222.001', intervaloSemilla, {
      documentoTipo: 'dni',
      nombreCompleto: '  Paciente Manual  ',
      telefono: '+54 9 388 400-0000',
    }),
  ).expect(201);
  turnoSemilla = res.body as Turno;
}, 120000);

afterAll(async () => {
  await cerrar();
});

describe('POST /v1/turnos (alta manual del profesional)', () => {
  it('crea paciente y turno con profesional de sesión, origen admin y contrato exacto', () => {
    expect(turnoSemilla).toMatchObject({
      inicio: intervaloSemilla.inicio,
      fin: intervaloSemilla.fin,
      estado: 'nuevo',
      origen: 'admin',
      profesionalId: PROF_A1,
      telefonoContactoCargado: true,
      fueraDeHorario: false,
      paciente: {
        nombreCompleto: 'Paciente Manual',
        documentoTipo: 'DNI',
        documentoNumero: '30222001',
      },
    });
    expect(Object.keys(turnoSemilla).sort()).toEqual(
      [
        'id',
        'inicio',
        'fin',
        'estado',
        'origen',
        'profesionalId',
        'paciente',
        'telefonoContactoCargado',
        'fueraDeHorario',
      ].sort(),
    );
    expect(Object.keys(turnoSemilla.paciente).sort()).toEqual(
      ['id', 'nombreCompleto', 'documentoTipo', 'documentoNumero'].sort(),
    );
    expect(turnoSemilla).not.toHaveProperty('telefono');
  });

  it('reutiliza un paciente conocido sin exigir nombre y permite crearlo confirmado', async () => {
    const intervalo = intervaloFuturo(3, 13);
    const res = await crearManual(
      cuerpoManual('30 222 001', intervalo, {
        nombreCompleto: undefined,
        estadoInicial: 'confirmado',
      }),
    ).expect(201);

    expect(res.body.estado).toBe('confirmado');
    expect(res.body.paciente.id).toBe(turnoSemilla.paciente.id);
    expect(res.body.paciente.nombreCompleto).toBe('Paciente Manual');
    // RN-2.6: el booleano es del contacto de esta reserva; no se copia desde pacientes.telefono.
    expect(res.body.telefonoContactoCargado).toBe(false);
    const notificaciones = await driver.consultarComoAdministrador<{ id: string }>(
      `select id from ${SCHEMA_A}.notificaciones where turno_id = $1`,
      [res.body.id],
    );
    expect(notificaciones).toEqual([]);
  });

  it('programa recordatorios del teléfono de la reserva y encola Calendar en la misma escritura', async () => {
    const notificaciones = await driver.consultarComoAdministrador<{
      plantilla: string;
      destino: string;
      estado: string;
    }>(
      `select plantilla, destino, estado from ${SCHEMA_A}.notificaciones
        where turno_id = $1 order by plantilla`,
      [turnoSemilla.id],
    );
    expect(notificaciones).toEqual([
      { plantilla: 'recordatorio_24h', destino: '+5493884000000', estado: 'pendiente' },
      { plantilla: 'recordatorio_2h', destino: '+5493884000000', estado: 'pendiente' },
    ]);

    const pendientes = await driver.consultarComoAdministrador<{
      estado: string;
      google_event_id: string | null;
    }>(
      `select estado, google_event_id from ${SCHEMA_A}.sincronizaciones_calendario
        where turno_id = $1`,
      [turnoSemilla.id],
    );
    expect(pendientes).toEqual([{ estado: 'pendiente', google_event_id: null }]);
  });

  it('devuelve 409 TURNO_SUPERPUESTO al solapar un turno activo', async () => {
    const solapado = {
      inicio: new Date(Date.parse(intervaloSemilla.inicio) + 15 * 60 * 1000).toISOString(),
      fin: new Date(Date.parse(intervaloSemilla.fin) + 15 * 60 * 1000).toISOString(),
    };
    const res = await crearManual(cuerpoManual('30222002', solapado)).expect(409);
    expect(res.body.codigo).toBe('TURNO_SUPERPUESTO');
  });

  it('devuelve 409 TURNO_SUPERPUESTO al solapar un bloqueo de agenda', async () => {
    const bloqueo = intervaloFuturo(4, 12, 0, 60);
    await request(app.getHttpServer())
      .post('/v1/agenda/bloqueos')
      .set(auth('profesional'))
      .send({ ...bloqueo, motivo: 'No atiende' })
      .expect(201);
    const intento = {
      inicio: new Date(Date.parse(bloqueo.inicio) + 15 * 60 * 1000).toISOString(),
      fin: new Date(Date.parse(bloqueo.inicio) + 45 * 60 * 1000).toISOString(),
    };
    const res = await crearManual(cuerpoManual('30222003', intento)).expect(409);
    expect(res.body.codigo).toBe('TURNO_SUPERPUESTO');
  });

  it('acepta un intervalo fuera de la franja vigente y lo marca fueraDeHorario', async () => {
    const fuera = intervaloFuturo(5, 17); // 14:00 en Argentina/Jujuy, después del cierre 13:00.
    const res = await crearManual(cuerpoManual('30222004', fuera)).expect(201);
    expect(res.body.fueraDeHorario).toBe(true);
    expect(res.body.inicio).toBe(fuera.inicio);
  });

  it('también marca fueraDeHorario un intervalo manual que no coincide con un hueco exacto', async () => {
    const arbitrario = intervaloFuturo(5, 12, 10, 15);
    const res = await crearManual(cuerpoManual('30222005', arbitrario)).expect(201);
    expect(res.body.fueraDeHorario).toBe(true);
  });

  it('exige nombreCompleto cuando el documento todavía no comparte agenda con el profesional', async () => {
    const res = await crearManual({
      documentoNumero: '30222006',
      inicio: intervaloFuturo(6, 12).inicio,
      fin: intervaloFuturo(6, 12).fin,
    }).expect(400);
    expect(res.body.codigo).toBe('SOLICITUD_INVALIDA');
    expect(res.body.detail).toContain('nombreCompleto');
  });

  it('rechaza pasado, intervalo invertido, documento, teléfono o estado inicial inválidos', async () => {
    const pasado = {
      inicio: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
      fin: new Date(Date.now() - 90 * 60 * 1000).toISOString(),
    };
    const resPasado = await crearManual(cuerpoManual('30222007', pasado)).expect(422);
    expect(resPasado.body.codigo).toBe('FUERA_DE_HORARIO');

    const invertido = intervaloFuturo(6, 13);
    const resInvertido = await crearManual(
      cuerpoManual('30222007', { inicio: invertido.fin, fin: invertido.inicio }),
    ).expect(400);
    expect(resInvertido.body.codigo).toBe('SOLICITUD_INVALIDA');

    for (const extra of [
      { documentoNumero: '123' },
      { telefono: '3884000000' },
      { estadoInicial: 'reservado' },
    ]) {
      const res = await crearManual(cuerpoManual('30222007', intervaloFuturo(6, 14), extra)).expect(
        400,
      );
      expect(res.body.codigo).toBe('SOLICITUD_INVALIDA');
    }
  });

  it('rechaza profesionalId en el body: el profesional sale solo de la sesión', async () => {
    const res = await crearManual(
      cuerpoManual('30222008', intervaloFuturo(6, 15), {
        profesionalId: '30000000-0000-4000-8000-000000000004',
      }),
    ).expect(400);
    expect(res.body.codigo).toBe('SOLICITUD_INVALIDA');
  });

  it('misma Idempotency-Key y cuerpo repite la respuesta sin duplicar; cuerpo distinto da 409', async () => {
    const intervalo = intervaloFuturo(7, 12);
    const clave = randomUUID();
    const cuerpo = cuerpoManual('30222009', intervalo);
    const primera = await request(app.getHttpServer())
      .post('/v1/turnos')
      .set(auth('profesional'))
      .set('Idempotency-Key', clave)
      .send(cuerpo)
      .expect(201);
    const repetida = await request(app.getHttpServer())
      .post('/v1/turnos')
      .set(auth('profesional'))
      .set('Idempotency-Key', clave)
      .send(cuerpo)
      .expect(201);
    expect(repetida.body).toEqual(primera.body);
    expect(await contarTurnosEn(intervalo.inicio)).toBe(1);

    const conflicto = await request(app.getHttpServer())
      .post('/v1/turnos')
      .set(auth('profesional'))
      .set('Idempotency-Key', clave)
      .send({ ...cuerpo, telefono: '+5493884000001' })
      .expect(409);
    expect(conflicto.body.codigo).toBe('IDEMPOTENCIA_CONFLICTO');
  });

  it('una Idempotency-Key inválida se trata como ausente según la convención opcional existente', async () => {
    const res = await request(app.getHttpServer())
      .post('/v1/turnos')
      .set('Authorization', `Bearer ${tokenDev('profesional')}`)
      .set('Idempotency-Key', 'no-es-un-uuid')
      .send(cuerpoManual('30222013', intervaloFuturo(8, 15), { nombreCompleto: 'Paciente Manual' }))
      .expect(201);
    expect(res.body.origen).toBe('admin');
  });

  it('dos altas simultáneas del mismo intervalo no producen doble reserva', async () => {
    const intervalo = intervaloFuturo(8, 12);
    const [r1, r2] = await Promise.all([
      crearManual(cuerpoManual('30222010', intervalo)),
      crearManual(cuerpoManual('30222011', intervalo)),
    ]);
    expect([r1.status, r2.status].sort()).toEqual([201, 409]);
    const perdedora = r1.status === 409 ? r1 : r2;
    expect(perdedora.body.codigo).toBe('TURNO_SUPERPUESTO');
    expect(await contarTurnosEn(intervalo.inicio)).toBe(1);
  });

  it('registra auditoría turno.crear sin documento, nombre ni teléfono del paciente', async () => {
    const filas = await driver.consultarComoAdministrador<{
      accion: string;
      detalle: Record<string, unknown>;
    }>(`select accion, detalle from ${SCHEMA_A}.auditoria where recurso_id = $1`, [
      turnoSemilla.id,
    ]);
    const creado = filas.find((f) => f.accion === 'turno.crear');
    expect(creado).toBeDefined();
    expect(creado?.detalle).toMatchObject({
      inicio: intervaloSemilla.inicio,
      fin: intervaloSemilla.fin,
      profesionalId: PROF_A1,
      origen: 'admin',
      estadoInicial: 'nuevo',
    });
    const serializado = JSON.stringify(creado?.detalle);
    expect(serializado).not.toContain('30222001');
    expect(serializado).not.toContain('Paciente Manual');
    expect(serializado).not.toContain('5493884000000');
  });

  it('401 sin token y 403 para roles sin alta manual propia', async () => {
    const cuerpo = cuerpoManual('30222012', intervaloFuturo(8, 13));
    await request(app.getHttpServer()).post('/v1/turnos').send(cuerpo).expect(401);
    for (const rol of [
      'presidencia',
      'secretaria',
      'tesoreria',
      'administrador-institucion',
    ] as const) {
      const res = await crearManual(cuerpo, rol).expect(403);
      expect(res.body.codigo).toBe('SIN_PERMISO');
    }
    for (const rol of ['paciente', 'profesional-sin-legajo'] as const) {
      const res = await crearManual(cuerpo, rol).expect(403);
      expect(res.body.codigo).toBe('PROFESIONAL_NO_VINCULADO');
    }
  });

  it('el profesional del otro tenant no crea ni ve datos del tenant A', async () => {
    const intervalo = intervaloFuturo(8, 14);
    const res = await crearManual(
      cuerpoManual('30222001', intervalo, { nombreCompleto: 'Paciente Manual' }),
      'profesional-b',
    ).expect(201);
    expect(res.body.paciente.documentoNumero).toBe('30222001');
    expect(res.body.paciente.id).not.toBe(turnoSemilla.paciente.id);

    const filasA = await driver.consultarComoAdministrador<{ total: number }>(
      `select count(*)::int as total from ${SCHEMA_A}.turnos where inicio = $1::timestamptz`,
      [intervalo.inicio],
    );
    expect(filasA[0].total).toBe(0);
  });
});
