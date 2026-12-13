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
import type { ClaveUsuarioDev } from '../../../src/modules/auth/drivers/usuarios-dev';

let app: INestApplication;
let driver: PgliteDriver;
let cerrar: () => Promise<void>;

type Hueco = { inicio: string; fin: string };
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
const base = `/v1/publico/${SLUG_A}/turnos`;

async function huecosLibres(profesionalId = PROF_A1, hasta = fechaTenant(4)): Promise<Hueco[]> {
  const res = await request(app.getHttpServer())
    .get(`${base}/disponibilidad`)
    .query({ profesionalId, desde: fechaTenant(0), hasta })
    .expect(200);
  return res.body.huecos as Hueco[];
}

/** Reserva pública de apoyo: crea el turno como lo haría un paciente real. */
async function reservar(documentoNumero: string, profesionalId = PROF_A1): Promise<Turno['id']> {
  const [hueco] = await huecosLibres(profesionalId);
  const res = await request(app.getHttpServer())
    .post(base)
    .set('Idempotency-Key', randomUUID())
    .send({
      profesionalId,
      documentoNumero,
      nombreCompleto: 'Ana Ejemplo',
      telefono: '+540000000001',
      inicio: hueco.inicio,
      fin: hueco.fin,
    })
    .expect(201);
  return res.body.turnoId;
}

beforeAll(async () => {
  const prueba = await crearAppTurnos();
  app = prueba.app;
  driver = prueba.driver;
  cerrar = prueba.cerrar;
}, 120000);

afterAll(async () => {
  await cerrar();
});

describe('HU-2.6 agenda del profesional (GET /v1/turnos)', () => {
  it('lista solo los turnos propios con el paciente mínimo', async () => {
    const turnoId = await reservar('31000111');
    const res = await request(app.getHttpServer())
      .get('/v1/turnos')
      .set(auth('profesional'))
      .expect(200);
    const datos = res.body.datos as Turno[];
    expect(datos.some((t) => t.id === turnoId)).toBe(true);
    for (const t of datos) {
      expect(t.profesionalId).toBe(PROF_A1);
      expect(t.paciente.documentoTipo).toBe('DNI');
      expect(typeof t.telefonoContactoCargado).toBe('boolean');
      expect(t).not.toHaveProperty('telefonoContacto');
      expect(t).not.toHaveProperty('telefono');
    }
  });

  it('filtra por ventana y por estado', async () => {
    const turnoId = await reservar('31000222');
    const detalle = await request(app.getHttpServer())
      .get(`/v1/turnos/${turnoId}`)
      .set(auth('profesional'))
      .expect(200);
    const inicio = detalle.body.inicio as string;
    const filtrada = await request(app.getHttpServer())
      .get('/v1/turnos')
      .set(auth('profesional'))
      .query({ desde: inicio, hasta: detalle.body.fin, estado: 'nuevo' })
      .expect(200);
    expect((filtrada.body.datos as Turno[]).some((t) => t.id === turnoId)).toBe(true);
    const otros = await request(app.getHttpServer())
      .get('/v1/turnos')
      .set(auth('profesional'))
      .query({ estado: 'cancelado' })
      .expect(200);
    expect((otros.body.datos as Turno[]).some((t) => t.id === turnoId)).toBe(false);
  });

  it('400 cuando desde es posterior a hasta', async () => {
    await request(app.getHttpServer())
      .get('/v1/turnos')
      .set(auth('profesional'))
      .query({ desde: fechaTenant(5), hasta: fechaTenant(1) })
      .expect(400);
  });

  it('401 sin token y 403 para roles sin turno.leer', async () => {
    await request(app.getHttpServer()).get('/v1/turnos').expect(401);
    for (const rol of ['tesoreria', 'administrador-institucion'] as const) {
      const res = await request(app.getHttpServer()).get('/v1/turnos').set(auth(rol)).expect(403);
      expect(res.body.codigo).toBe('SIN_PERMISO');
    }
  });

  it('profesional sin legajo recibe 403 PROFESIONAL_NO_VINCULADO', async () => {
    const res = await request(app.getHttpServer())
      .get('/v1/turnos')
      .set(auth('profesional-sin-legajo'))
      .expect(403);
    expect(res.body.codigo).toBe('PROFESIONAL_NO_VINCULADO');
  });
});

describe('GET /v1/turnos/{turnoId} (detalle)', () => {
  it('devuelve el turno propio con paciente completo', async () => {
    const turnoId = await reservar('31000333');
    const res = await request(app.getHttpServer())
      .get(`/v1/turnos/${turnoId}`)
      .set(auth('profesional'))
      .expect(200);
    expect(res.body.id).toBe(turnoId);
    expect(res.body.paciente).toMatchObject({
      id: expect.any(String),
      documentoTipo: 'DNI',
      documentoNumero: '31000333',
    });
  });

  it('404 uniforme para turno ajeno o inexistente', async () => {
    const ajeno = await reservar('31000444', PROF_A4);
    for (const turnoId of [ajeno, '00000000-0000-4000-8000-000000000099']) {
      const res = await request(app.getHttpServer())
        .get(`/v1/turnos/${turnoId}`)
        .set(auth('profesional'))
        .expect(404);
      expect(res.body.codigo).toBe('NO_ENCONTRADO');
    }
  });
});

describe('HU-2.8 transiciones del turno', () => {
  it('confirmar pasa a confirmado; la segunda vez es TRANSICION_INVALIDA', async () => {
    const turnoId = await reservar('31000555');
    const res = await request(app.getHttpServer())
      .post(`/v1/turnos/${turnoId}/confirmar`)
      .set(auth('profesional'))
      .expect(200);
    expect(res.body.estado).toBe('confirmado');
    const repetir = await request(app.getHttpServer())
      .post(`/v1/turnos/${turnoId}/confirmar`)
      .set(auth('profesional'))
      .expect(422);
    expect(repetir.body.codigo).toBe('TRANSICION_INVALIDA');
  });

  it('cancelar libera el hueco y el turno queda cancelado', async () => {
    const turnoId = await reservar('31000666');
    const antes = await request(app.getHttpServer())
      .get(`/v1/turnos/${turnoId}`)
      .set(auth('profesional'))
      .expect(200);
    const res = await request(app.getHttpServer())
      .post(`/v1/turnos/${turnoId}/cancelar`)
      .set(auth('profesional'))
      .expect(200);
    expect(res.body.estado).toBe('cancelado');
    // El hueco vuelve a la disponibilidad pública.
    const libres = await huecosLibres();
    expect(libres.some((h) => h.inicio === antes.body.inicio && h.fin === antes.body.fin)).toBe(
      true,
    );
    // Cancelar de nuevo o sobre un turno ya cancelado: 422.
    const repetir = await request(app.getHttpServer())
      .post(`/v1/turnos/${turnoId}/cancelar`)
      .set(auth('profesional'))
      .expect(422);
    expect(repetir.body.codigo).toBe('TRANSICION_INVALIDA');
  });

  it('reprogramar a un hueco ocupado da 409; a uno libre vuelve a nuevo', async () => {
    const primero = await reservar('31000777');
    const segundo = await reservar('31000888');
    const detallePrimero = await request(app.getHttpServer())
      .get(`/v1/turnos/${primero}`)
      .set(auth('profesional'))
      .expect(200);
    const detalleSegundo = await request(app.getHttpServer())
      .get(`/v1/turnos/${segundo}`)
      .set(auth('profesional'))
      .expect(200);
    const ocupado = await request(app.getHttpServer())
      .post(`/v1/turnos/${primero}/reprogramar`)
      .set(auth('profesional'))
      .send({ inicio: detalleSegundo.body.inicio, fin: detalleSegundo.body.fin })
      .expect(409);
    expect(ocupado.body.codigo).toBe('TURNO_SUPERPUESTO');
    // El turno no se movió.
    const sigue = await request(app.getHttpServer())
      .get(`/v1/turnos/${primero}`)
      .set(auth('profesional'))
      .expect(200);
    expect(sigue.body.inicio).toBe(detallePrimero.body.inicio);
    // A un hueco libre: 200 y estado nuevo.
    const libre = (await huecosLibres()).find(
      (h) => h.inicio !== detallePrimero.body.inicio && h.inicio !== detalleSegundo.body.inicio,
    );
    expect(libre).toBeDefined();
    const movido = await request(app.getHttpServer())
      .post(`/v1/turnos/${primero}/reprogramar`)
      .set(auth('profesional'))
      .send({ inicio: libre!.inicio, fin: libre!.fin })
      .expect(200);
    expect(movido.body.estado).toBe('nuevo');
    expect(movido.body.inicio).toBe(libre!.inicio);
  });

  it('reprogramar a un intervalo que no es hueco da 422 FUERA_DE_HORARIO', async () => {
    const turnoId = await reservar('31000999');
    const res = await request(app.getHttpServer())
      .post(`/v1/turnos/${turnoId}/reprogramar`)
      .set(auth('profesional'))
      .send({ inicio: '2099-01-05T12:00:00.000Z', fin: '2099-01-05T12:30:00.000Z' })
      .expect(422);
    expect(res.body.codigo).toBe('FUERA_DE_HORARIO');
  });

  it('turno ajeno o inexistente responde 404 en las tres transiciones', async () => {
    const ajeno = await reservar('31001010', PROF_A4);
    for (const accion of ['confirmar', 'cancelar', 'reprogramar']) {
      const res = await request(app.getHttpServer())
        .post(`/v1/turnos/${ajeno}/${accion}`)
        .set(auth('profesional'))
        .send(
          accion === 'reprogramar'
            ? { inicio: '2099-01-05T12:00:00.000Z', fin: '2099-01-05T12:30:00.000Z' }
            : {},
        );
      expect(res.status).toBe(404);
      expect(res.body.codigo).toBe('NO_ENCONTRADO');
    }
  });
});

describe('HU-2.7 horarios propios', () => {
  it('GET devuelve las franjas actuales del profesional', async () => {
    const res = await request(app.getHttpServer())
      .get('/v1/agenda/horarios')
      .set(auth('profesional'))
      .expect(200);
    expect(Array.isArray(res.body.franjas)).toBe(true);
    expect((res.body.franjas as unknown[]).length).toBe(7);
  });

  it('PUT reemplaza el conjunto completo', async () => {
    const franjas = [
      { diaSemana: 2, horaInicio: '08:00', horaFin: '12:00', duracionTurnoMinutos: 20 },
      {
        diaSemana: 4,
        horaInicio: '15:00',
        horaFin: '19:00',
        duracionTurnoMinutos: 40,
        vigenciaDesde: fechaTenant(0),
        vigenciaHasta: fechaTenant(10),
      },
    ];
    const previos = await request(app.getHttpServer())
      .get('/v1/turnos')
      .set(auth('profesional'))
      .expect(200);
    const antesDePut = Object.fromEntries(
      (previos.body.datos as Turno[]).map((t) => [t.id, t.estado]),
    );
    const res = await request(app.getHttpServer())
      .put('/v1/agenda/horarios')
      .set(auth('profesional'))
      .send({ franjas })
      .expect(200);
    expect(res.body.franjas).toEqual(franjas);
    // Los turnos existentes no se tocan (RN-2.9): mismos ids con mismos estados.
    const turnos = await request(app.getHttpServer())
      .get('/v1/turnos')
      .set(auth('profesional'))
      .expect(200);
    const estados = Object.fromEntries((turnos.body.datos as Turno[]).map((t) => [t.id, t.estado]));
    expect(estados).toEqual(antesDePut);
    // Restauro la franja semanal completa para los tests siguientes.
    const completas = Array.from({ length: 7 }, (_, i) => ({
      diaSemana: i + 1,
      horaInicio: '09:00',
      horaFin: '13:00',
      duracionTurnoMinutos: 30,
    }));
    await request(app.getHttpServer())
      .put('/v1/agenda/horarios')
      .set(auth('profesional'))
      .send({ franjas: completas })
      .expect(200);
  });

  it('PUT con franjas solapadas responde 400', async () => {
    const res = await request(app.getHttpServer())
      .put('/v1/agenda/horarios')
      .set(auth('profesional'))
      .send({
        franjas: [
          { diaSemana: 3, horaInicio: '09:00', horaFin: '12:00', duracionTurnoMinutos: 30 },
          { diaSemana: 3, horaInicio: '11:00', horaFin: '14:00', duracionTurnoMinutos: 30 },
        ],
      })
      .expect(400);
    expect(res.body.codigo).toBe('SOLICITUD_INVALIDA');
  });

  it('PUT con diaSemana o duración fuera de rango responde 400', async () => {
    await request(app.getHttpServer())
      .put('/v1/agenda/horarios')
      .set(auth('profesional'))
      .send({
        franjas: [
          { diaSemana: 9, horaInicio: '09:00', horaFin: '12:00', duracionTurnoMinutos: 30 },
        ],
      })
      .expect(400);
    await request(app.getHttpServer())
      .put('/v1/agenda/horarios')
      .set(auth('profesional'))
      .send({
        franjas: [{ diaSemana: 3, horaInicio: '09:00', horaFin: '12:00', duracionTurnoMinutos: 2 }],
      })
      .expect(400);
  });

  it('403 para roles sin horario.* y 401 sin token', async () => {
    await request(app.getHttpServer()).get('/v1/agenda/horarios').expect(401);
    for (const rol of ['presidencia', 'secretaria', 'paciente'] as const) {
      await request(app.getHttpServer()).get('/v1/agenda/horarios').set(auth(rol)).expect(403);
    }
  });
});

describe('HU-2.7/2.13 bloqueos propios', () => {
  it('alta, listado y borrado: el hueco sale y vuelve a la disponibilidad', async () => {
    const [hueco] = await huecosLibres();
    const res = await request(app.getHttpServer())
      .post('/v1/agenda/bloqueos')
      .set(auth('profesional'))
      .send({ inicio: hueco.inicio, fin: hueco.fin, motivo: 'Trámite' })
      .expect(201);
    const bloqueoId = res.body.id as string;
    expect(res.body).toMatchObject({ inicio: hueco.inicio, fin: hueco.fin, motivo: 'Trámite' });
    // Ya no figura como hueco libre.
    expect((await huecosLibres()).some((h) => h.inicio === hueco.inicio)).toBe(false);
    // Aparece en el listado.
    const lista = await request(app.getHttpServer())
      .get('/v1/agenda/bloqueos')
      .set(auth('profesional'))
      .expect(200);
    expect((lista.body.datos as { id: string }[]).some((b) => b.id === bloqueoId)).toBe(true);
    // DELETE libera el hueco.
    await request(app.getHttpServer())
      .delete(`/v1/agenda/bloqueos/${bloqueoId}`)
      .set(auth('profesional'))
      .expect(204);
    expect((await huecosLibres()).some((h) => h.inicio === hueco.inicio)).toBe(true);
  });

  it('409 INTERVALO_OCUPADO al bloquear sobre un turno y el turno queda intacto', async () => {
    const turnoId = await reservar('31001111');
    const detalle = await request(app.getHttpServer())
      .get(`/v1/turnos/${turnoId}`)
      .set(auth('profesional'))
      .expect(200);
    const res = await request(app.getHttpServer())
      .post('/v1/agenda/bloqueos')
      .set(auth('profesional'))
      .send({ inicio: detalle.body.inicio, fin: detalle.body.fin })
      .expect(409);
    expect(res.body.codigo).toBe('INTERVALO_OCUPADO');
    const sigue = await request(app.getHttpServer())
      .get(`/v1/turnos/${turnoId}`)
      .set(auth('profesional'))
      .expect(200);
    expect(sigue.body.estado).toBe('nuevo');
  });

  it('404 al borrar un bloqueo inexistente', async () => {
    await request(app.getHttpServer())
      .delete('/v1/agenda/bloqueos/00000000-0000-4000-8000-000000000099')
      .set(auth('profesional'))
      .expect(404);
  });

  it('403 para roles sin bloqueo.*', async () => {
    for (const rol of ['presidencia', 'secretaria', 'paciente'] as const) {
      await request(app.getHttpServer()).get('/v1/agenda/bloqueos').set(auth(rol)).expect(403);
      await request(app.getHttpServer())
        .post('/v1/agenda/bloqueos')
        .set(auth(rol))
        .send({ inicio: '2099-01-05T12:00:00.000Z', fin: '2099-01-05T13:00:00.000Z' })
        .expect(403);
    }
  });
});

describe('HU-2.9 historial por paciente', () => {
  it('lista solo los turnos del paciente con el profesional del contexto', async () => {
    const t1 = await reservar('31001212');
    const detalle = await request(app.getHttpServer())
      .get(`/v1/turnos/${t1}`)
      .set(auth('profesional'))
      .expect(200);
    const pacienteId = detalle.body.paciente.id as string;
    // El mismo DNI reserva con la otra profesional: no comparte agenda.
    await reservar('31001212', PROF_A4);
    const res = await request(app.getHttpServer())
      .get(`/v1/pacientes/${pacienteId}/turnos`)
      .set(auth('profesional'))
      .expect(200);
    const datos = res.body.datos as Turno[];
    expect(datos.length).toBeGreaterThanOrEqual(1);
    for (const t of datos) {
      expect(t.paciente.id).toBe(pacienteId);
      expect(t.profesionalId).toBe(PROF_A1);
    }
  });

  it('paciente inexistente responde listado vacío (no revela existencia)', async () => {
    const res = await request(app.getHttpServer())
      .get('/v1/pacientes/00000000-0000-4000-8000-000000000099/turnos')
      .set(auth('profesional'))
      .expect(200);
    expect(res.body.datos).toEqual([]);
  });
});

describe('HU-2.18 lectura institucional de agendas', () => {
  it.each(['presidencia', 'secretaria'] as const)(
    '%s lista todos los turnos del tenant y filtra por profesionalId',
    async (rol) => {
      const propio = await reservar('31001313');
      const otroProfesional = await reservar('31001414', PROF_A4);
      const todos = await request(app.getHttpServer()).get('/v1/turnos').set(auth(rol)).expect(200);
      const ids = (todos.body.datos as Turno[]).map((t) => t.id);
      expect(ids).toContain(propio);
      expect(ids).toContain(otroProfesional);
      const filtrada = await request(app.getHttpServer())
        .get('/v1/turnos')
        .set(auth(rol))
        .query({ profesionalId: PROF_A1 })
        .expect(200);
      const filtrados = filtrada.body.datos as Turno[];
      expect(filtrados.length).toBeGreaterThanOrEqual(1);
      for (const t of filtrados) expect(t.profesionalId).toBe(PROF_A1);
    },
  );

  it.each(['presidencia', 'secretaria'] as const)(
    '%s lee el detalle con nombre y documento del paciente',
    async (rol) => {
      const turnoId = await reservar('31001515');
      const res = await request(app.getHttpServer())
        .get(`/v1/turnos/${turnoId}`)
        .set(auth(rol))
        .expect(200);
      expect(res.body.paciente.documentoNumero).toBe('31001515');
      expect(res.body.paciente.nombreCompleto).toBe('Ana Ejemplo');
    },
  );

  it.each(['presidencia', 'secretaria'] as const)(
    '%s no puede confirmar, cancelar, reprogramar ni tocar horarios/bloqueos (403)',
    async (rol) => {
      const turnoId = await reservar('31001616');
      for (const accion of ['confirmar', 'cancelar', 'reprogramar']) {
        const res = await request(app.getHttpServer())
          .post(`/v1/turnos/${turnoId}/${accion}`)
          .set(auth(rol))
          .send(
            accion === 'reprogramar'
              ? { inicio: '2099-01-05T12:00:00.000Z', fin: '2099-01-05T12:30:00.000Z' }
              : {},
          );
        expect(res.status).toBe(403);
        expect(res.body.codigo).toBe('SIN_PERMISO');
      }
      await request(app.getHttpServer())
        .put('/v1/agenda/horarios')
        .set(auth(rol))
        .send({ franjas: [] })
        .expect(403);
      await request(app.getHttpServer())
        .post('/v1/agenda/bloqueos')
        .set(auth(rol))
        .send({ inicio: '2099-01-05T12:00:00.000Z', fin: '2099-01-05T13:00:00.000Z' })
        .expect(403);
    },
  );

  it('el profesional no ve turnos del otro profesional ni con ?profesionalId=', async () => {
    const ajeno = await reservar('31001717', PROF_A4);
    const lista = await request(app.getHttpServer())
      .get('/v1/turnos')
      .set(auth('profesional'))
      .query({ profesionalId: PROF_A4 })
      .expect(200);
    const ids = (lista.body.datos as Turno[]).map((t) => t.id);
    expect(ids).not.toContain(ajeno);
    for (const t of lista.body.datos as Turno[]) expect(t.profesionalId).toBe(PROF_A1);
  });
});

describe('auditoría de reserva y cancelación', () => {
  it('registra turno.crear en la reserva pública y turno.cancelar al cancelar', async () => {
    const turnoId = await reservar('31001818');
    await request(app.getHttpServer())
      .post(`/v1/turnos/${turnoId}/cancelar`)
      .set(auth('profesional'))
      .expect(200);
    const filas = await driver.consultarComoAdministrador<{ accion: string }>(
      `select accion from ${SCHEMA_A}.auditoria where recurso_id = $1 order by ocurrido_en`,
      [turnoId],
    );
    const acciones = filas.map((f) => f.accion);
    expect(acciones).toContain('turno.crear');
    expect(acciones).toContain('turno.cancelar');
  });
});
