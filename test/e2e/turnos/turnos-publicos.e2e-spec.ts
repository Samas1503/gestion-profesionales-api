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
  PROF_A3,
  PROF_A4,
  SCHEMA_A,
  SLUG_A,
} from './entorno-de-prueba';

let app: INestApplication;
let driver: PgliteDriver;
let cerrar: () => Promise<void>;

const base = (slug = SLUG_A) => `/v1/publico/${slug}/turnos`;

type Hueco = { inicio: string; fin: string };

/** Primer hueco libre disponible en la ventana [desde, hasta] (inclusive). */
async function primerHueco(
  profesionalId: string,
  desde = fechaTenant(0),
  hasta = fechaTenant(4),
): Promise<Hueco> {
  const res = await request(app.getHttpServer())
    .get(`${base()}/disponibilidad`)
    .query({ profesionalId, desde, hasta })
    .expect(200);
  const huecos = (res.body.huecos ?? []) as Hueco[];
  expect(huecos.length).toBeGreaterThan(0);
  return huecos[0];
}

function reservaValida(hueco: Hueco, documentoNumero: string) {
  return {
    profesionalId: PROF_A1,
    documentoNumero,
    nombreCompleto: 'Ana Ejemplo',
    telefono: '+540000000001',
    inicio: hueco.inicio,
    fin: hueco.fin,
  };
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

describe('HU-2.1 GET /v1/publico/{slug}/turnos/profesionales', () => {
  it('lista solo habilitados con franja, ordenados por nombre', async () => {
    const res = await request(app.getHttpServer()).get(`${base()}/profesionales`).expect(200);
    expect(res.headers['cache-control']).toContain('public');
    expect(res.headers['cache-control']).toContain('max-age=300');
    const datos = res.body.datos as { id: string; nombreCompleto: string }[];
    const ids = datos.map((d) => d.id);
    expect(ids).toContain(PROF_A1);
    expect(ids).toContain(PROF_A4);
    // Pendiente (A2) y no habilitada (A3) no aparecen; B1 es de otro tenant.
    expect(ids).not.toContain(PROF_A3);
    expect(datos).toHaveLength(2);
    expect(datos.map((d) => d.nombreCompleto)).toEqual(['Ana Ejemplo', 'Delfina Ejemplo']);
  });

  it('expone solo id y nombreCompleto (minimización RN-2.6)', async () => {
    const res = await request(app.getHttpServer()).get(`${base()}/profesionales`).expect(200);
    for (const item of res.body.datos as Record<string, unknown>[])
      expect(Object.keys(item).sort()).toEqual(['id', 'nombreCompleto']);
    const texto = JSON.stringify(res.body);
    for (const prohibido of ['matricula', 'telefono', 'email', 'dni', 'lugarAtencion'])
      expect(texto).not.toContain(prohibido);
  });

  it('tenant desconocido responde el mismo 404', async () => {
    const res = await request(app.getHttpServer())
      .get(`${base('tenant-que-no-existe')}/profesionales`)
      .expect(404);
    expect(res.body.codigo).toBe('NO_ENCONTRADO');
  });
});

describe('HU-2.2 GET /v1/publico/{slug}/turnos/disponibilidad', () => {
  it('devuelve zona IANA y huecos libres ordenados', async () => {
    const res = await request(app.getHttpServer())
      .get(`${base()}/disponibilidad`)
      .query({ profesionalId: PROF_A1, desde: fechaTenant(0), hasta: fechaTenant(3) })
      .expect(200);
    expect(res.headers['cache-control']).toContain('no-store');
    expect(res.body.zonaHoraria).toBe('America/Argentina/Jujuy');
    const huecos = res.body.huecos as Hueco[];
    expect(huecos.length).toBeGreaterThan(0);
    for (const h of huecos) {
      expect(new Date(h.fin).getTime() - new Date(h.inicio).getTime()).toBe(30 * 60 * 1000);
      expect(new Date(h.inicio).getTime()).toBeGreaterThan(Date.now());
    }
    const inicios = huecos.map((h) => h.inicio);
    expect(inicios).toEqual([...inicios].sort());
    // Payload mínimo: solo instantes, nunca datos de pacientes.
    for (const h of huecos) expect(Object.keys(h).sort()).toEqual(['fin', 'inicio']);
  });

  it('respeta la duración de la franja del profesional (60 min para A4)', async () => {
    const res = await request(app.getHttpServer())
      .get(`${base()}/disponibilidad`)
      .query({ profesionalId: PROF_A4, desde: fechaTenant(0), hasta: fechaTenant(2) })
      .expect(200);
    const huecos = res.body.huecos as Hueco[];
    expect(huecos.length).toBeGreaterThan(0);
    for (const h of huecos)
      expect(new Date(h.fin).getTime() - new Date(h.inicio).getTime()).toBe(60 * 60 * 1000);
  });

  it('404 uniforme para profesional inexistente o sin agenda', async () => {
    for (const profesionalId of [
      '00000000-0000-4000-8000-000000000099', // inexistente
      PROF_A3, // no habilitada
    ]) {
      const res = await request(app.getHttpServer())
        .get(`${base()}/disponibilidad`)
        .query({ profesionalId, desde: fechaTenant(0), hasta: fechaTenant(2) })
        .expect(404);
      expect(res.body.codigo).toBe('NO_ENCONTRADO');
    }
  });

  it('400 SOLICITUD_INVALIDA fuera de la ventana de 15 días', async () => {
    const res = await request(app.getHttpServer())
      .get(`${base()}/disponibilidad`)
      .query({ profesionalId: PROF_A1, desde: fechaTenant(0), hasta: fechaTenant(20) })
      .expect(400);
    expect(res.body.codigo).toBe('SOLICITUD_INVALIDA');
  });

  it('400 cuando falta un parámetro requerido', async () => {
    await request(app.getHttpServer())
      .get(`${base()}/disponibilidad`)
      .query({ desde: fechaTenant(0), hasta: fechaTenant(2) })
      .expect(400);
  });
});

describe('HU-2.3 POST /v1/publico/{slug}/turnos (reserva con DNI)', () => {
  it('reserva un hueco libre y devuelve ReservaConfirmada', async () => {
    const hueco = await primerHueco(PROF_A1);
    const res = await request(app.getHttpServer())
      .post(base())
      .set('Idempotency-Key', randomUUID())
      .send(reservaValida(hueco, '30111222'))
      .expect(201);
    expect(res.body).toMatchObject({
      turnoId: expect.any(String),
      inicio: hueco.inicio,
      fin: hueco.fin,
      estado: 'nuevo',
      profesional: { id: PROF_A1, nombreCompleto: 'Ana Ejemplo' },
    });
    // El hueco reservado deja de aparecer en la disponibilidad.
    const despues = await request(app.getHttpServer())
      .get(`${base()}/disponibilidad`)
      .query({ profesionalId: PROF_A1, desde: fechaTenant(0), hasta: fechaTenant(4) })
      .expect(200);
    const libres = (despues.body.huecos as Hueco[]).map((h) => h.inicio);
    expect(libres).not.toContain(hueco.inicio);
  });

  it('normaliza el DNI con puntos y acepta documentoTipo omitido', async () => {
    const hueco = await primerHueco(PROF_A1);
    await request(app.getHttpServer())
      .post(base())
      .set('Idempotency-Key', randomUUID())
      .send({ ...reservaValida(hueco, '30.555.666'), nombreCompleto: undefined })
      .expect(201);
  });

  it.each([
    ['DNI de 9 dígitos', '123456789'],
    ['DNI de 6 dígitos', '123456'],
    ['DNI con letras', '12A45678'],
  ])('400 SOLICITUD_INVALIDA con %s', async (_rotulo, documentoNumero) => {
    const hueco = await primerHueco(PROF_A1);
    const res = await request(app.getHttpServer())
      .post(base())
      .set('Idempotency-Key', randomUUID())
      .send(reservaValida(hueco, documentoNumero))
      .expect(400);
    expect(res.body.codigo).toBe('SOLICITUD_INVALIDA');
  });

  it('400 con teléfono que no es E.164', async () => {
    const hueco = await primerHueco(PROF_A1);
    const res = await request(app.getHttpServer())
      .post(base())
      .set('Idempotency-Key', randomUUID())
      .send({ ...reservaValida(hueco, '30444555'), telefono: '388-000-0000' })
      .expect(400);
    expect(res.body.codigo).toBe('SOLICITUD_INVALIDA');
  });

  it('422 FUERA_DE_HORARIO con un intervalo que no es un hueco exacto', async () => {
    const hueco = await primerHueco(PROF_A1);
    // Mismo inicio válido pero fin desplazado 10 minutos: no coincide con ningún hueco.
    const finCorrido = new Date(new Date(hueco.fin).getTime() + 10 * 60 * 1000).toISOString();
    const res = await request(app.getHttpServer())
      .post(base())
      .set('Idempotency-Key', randomUUID())
      .send(reservaValida({ inicio: hueco.inicio, fin: finCorrido }, '30777888'))
      .expect(422);
    expect(res.body.codigo).toBe('FUERA_DE_HORARIO');
  });

  it('422 FUERA_DE_HORARIO con un intervalo fuera de ventana', async () => {
    const res = await request(app.getHttpServer())
      .post(base())
      .set('Idempotency-Key', randomUUID())
      .send(
        reservaValida(
          { inicio: '2099-01-05T12:00:00.000Z', fin: '2099-01-05T12:30:00.000Z' },
          '30666777',
        ),
      )
      .expect(422);
    expect(res.body.codigo).toBe('FUERA_DE_HORARIO');
  });

  it('404 para profesional inexistente o sin agenda', async () => {
    const hueco = { inicio: '2099-01-05T12:00:00.000Z', fin: '2099-01-05T12:30:00.000Z' };
    const res = await request(app.getHttpServer())
      .post(base())
      .set('Idempotency-Key', randomUUID())
      .send({ ...reservaValida(hueco, '30999000'), profesionalId: PROF_A3 })
      .expect(404);
    expect(res.body.codigo).toBe('NO_ENCONTRADO');
  });

  it('no modifica el teléfono de un paciente existente (RN-2.5/2.6)', async () => {
    const hueco1 = await primerHueco(PROF_A1);
    await request(app.getHttpServer())
      .post(base())
      .set('Idempotency-Key', randomUUID())
      .send({ ...reservaValida(hueco1, '30101010'), telefono: '+540000001111' })
      .expect(201);
    // Segunda reserva del mismo DNI con otro teléfono: el guardado queda.
    const despues = await request(app.getHttpServer())
      .get(`${base()}/disponibilidad`)
      .query({ profesionalId: PROF_A1, desde: fechaTenant(0), hasta: fechaTenant(4) })
      .expect(200);
    const hueco2 = (despues.body.huecos as Hueco[])[0];
    await request(app.getHttpServer())
      .post(base())
      .set('Idempotency-Key', randomUUID())
      .send({ ...reservaValida(hueco2, '30101010'), telefono: '+540000002222' })
      .expect(201);
    const filas = await driver.consultarComoAdministrador<{ telefono: string }>(
      `select telefono from ${SCHEMA_A}.pacientes where documento_numero = '30101010'`,
    );
    expect(filas).toHaveLength(1);
    expect(filas[0].telefono).toBe('+540000001111');
  });

  it('422 TOPE_DE_TURNOS al superar el máximo de activos por documento', async () => {
    const documento = '30222333';
    for (let i = 0; i < 2; i += 1) {
      const hueco = await primerHueco(PROF_A1);
      await request(app.getHttpServer())
        .post(base())
        .set('Idempotency-Key', randomUUID())
        .send(reservaValida(hueco, documento))
        .expect(201);
    }
    const hueco3 = await primerHueco(PROF_A1);
    const res = await request(app.getHttpServer())
      .post(base())
      .set('Idempotency-Key', randomUUID())
      .send(reservaValida(hueco3, documento))
      .expect(422);
    expect(res.body.codigo).toBe('TOPE_DE_TURNOS');
  });
});

describe('HU-2.4 carrera de reservas', () => {
  it('dos reservas simultáneas del mismo hueco: una gana 201 y la otra 409', async () => {
    const hueco = await primerHueco(PROF_A1);
    const cuerpo1 = reservaValida(hueco, '30333444');
    const cuerpo2 = reservaValida(hueco, '30555666');
    const [r1, r2] = await Promise.all([
      request(app.getHttpServer()).post(base()).set('Idempotency-Key', randomUUID()).send(cuerpo1),
      request(app.getHttpServer()).post(base()).set('Idempotency-Key', randomUUID()).send(cuerpo2),
    ]);
    const estados = [r1.status, r2.status].sort();
    expect(estados).toEqual([201, 409]);
    const perdedora = r1.status === 409 ? r1 : r2;
    expect(perdedora.body.codigo).toBe('TURNO_SUPERPUESTO');
    // La ganadora tiene exactamente una ocupación: el hueco quedó tomado.
    const despues = await request(app.getHttpServer())
      .get(`${base()}/disponibilidad`)
      .query({ profesionalId: PROF_A1, desde: fechaTenant(0), hasta: fechaTenant(4) })
      .expect(200);
    const libres = (despues.body.huecos as Hueco[]).map((h) => h.inicio);
    expect(libres).not.toContain(hueco.inicio);
  });
});

describe('HU-2.5 reintento idempotente', () => {
  it('misma clave y cuerpo devuelven la reserva original sin duplicar', async () => {
    const hueco = await primerHueco(PROF_A1);
    const clave = randomUUID();
    const cuerpo = reservaValida(hueco, '30444555');
    const primera = await request(app.getHttpServer())
      .post(base())
      .set('Idempotency-Key', clave)
      .send(cuerpo)
      .expect(201);
    const segunda = await request(app.getHttpServer())
      .post(base())
      .set('Idempotency-Key', clave)
      .send(cuerpo)
      .expect(201);
    expect(segunda.body.turnoId).toBe(primera.body.turnoId);
    // No se creó un segundo turno: el listado muestra uno solo del documento.
    const agenda = await request(app.getHttpServer())
      .get('/v1/turnos')
      .set('Authorization', `Bearer ${tokenDev('profesional')}`)
      .expect(200);
    const delDocumento = (agenda.body.datos as { paciente: { documentoNumero: string } }[]).filter(
      (t) => t.paciente.documentoNumero === '30444555',
    );
    expect(delDocumento).toHaveLength(1);
  });

  it('misma clave con cuerpo distinto responde 409 IDEMPOTENCIA_CONFLICTO', async () => {
    const hueco = await primerHueco(PROF_A1);
    const clave = randomUUID();
    await request(app.getHttpServer())
      .post(base())
      .set('Idempotency-Key', clave)
      .send(reservaValida(hueco, '30555444'))
      .expect(201);
    const res = await request(app.getHttpServer())
      .post(base())
      .set('Idempotency-Key', clave)
      .send(reservaValida(hueco, '30555445'))
      .expect(409);
    expect(res.body.codigo).toBe('IDEMPOTENCIA_CONFLICTO');
  });

  it('428 IDEMPOTENCIA_REQUERIDA sin clave', async () => {
    const hueco = await primerHueco(PROF_A1);
    const res = await request(app.getHttpServer())
      .post(base())
      .send(reservaValida(hueco, '30666778'))
      .expect(428);
    expect(res.body.codigo).toBe('IDEMPOTENCIA_REQUERIDA');
  });

  it('428 con clave que no es UUID', async () => {
    const hueco = await primerHueco(PROF_A1);
    const res = await request(app.getHttpServer())
      .post(base())
      .set('Idempotency-Key', 'no-es-un-uuid')
      .send(reservaValida(hueco, '30666779'))
      .expect(428);
    expect(res.body.codigo).toBe('IDEMPOTENCIA_REQUERIDA');
  });
});
