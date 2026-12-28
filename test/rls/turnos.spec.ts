/**
 * RLS del pack agenda (etapa 2 §9): profesional solo ve turnos/pacientes
 * propios; presidencia/secretaría leen pero nunca escriben; el contexto
 * público (sin rol) solo alcanza horarios y ocupaciones por las funciones
 * definidor; el aislamiento por tenant queda garantizado por el schema más la
 * política tenant_id.
 */
import { PgliteDriver } from '../../src/database/drivers/pglite.driver';
import {
  comoRol,
  crearBaseRls,
  profesional,
  presidencia,
  secretaria,
  sinRol,
  sistema,
  SCHEMA_A,
  SCHEMA_B,
  PROF_A1,
  PROF_B1,
  TENANT_A,
  TENANT_B,
} from './util-rls';

let driver: PgliteDriver;
let cerrar: () => Promise<void>;

const PACIENTE_A = 'aa000000-0000-4000-8000-0000000000a3';
const PACIENTE_B = 'bb000000-0000-4000-8000-0000000000b2';
const TURNO_A1 = 'aa000000-0000-4000-8000-0000000000a4';
const TURNO_A2 = 'aa000000-0000-4000-8000-0000000000a5';
const TURNO_B1 = 'bb000000-0000-4000-8000-0000000000b3';
const PROF_A2 = 'aa000000-0000-4000-8000-0000000000a2';
const PACIENTE_SIN_TURNO = 'aa000000-0000-4000-8000-0000000000a6';
const PACIENTE_SOLO_A2 = 'aa000000-0000-4000-8000-0000000000a7';
const TURNO_SOLO_A2 = 'aa000000-0000-4000-8000-0000000000a8';

async function admin(sql: string, params: unknown[] = []): Promise<void> {
  await driver.consultarComoAdministrador(sql, params);
}

beforeAll(async () => {
  const base = await crearBaseRls();
  driver = base.driver;
  cerrar = base.cerrar;
  // PROF_A2 está habilitado para tener agenda propia en el tenant A.
  await admin(
    `update ${SCHEMA_A}.profesionales set estado_habilitacion = 'habilitado' where id = $1`,
    [PROF_A2],
  );
  for (const [schema, tenantId, profesionalId] of [
    [SCHEMA_A, TENANT_A, PROF_A1],
    [SCHEMA_A, TENANT_A, PROF_A2],
    [SCHEMA_B, TENANT_B, PROF_B1],
  ] as const)
    for (let dia = 1; dia <= 7; dia += 1)
      await admin(
        `insert into ${schema}.horarios(tenant_id, profesional_id, dia_semana, hora_inicio_min, hora_fin_min, duracion_turno_minutos)
         values ($1,$2,$3,540,780,30)`,
        [tenantId, profesionalId, dia],
      );
  await admin(
    `insert into ${SCHEMA_A}.pacientes(id, tenant_id, documento_tipo, documento_numero, nombre_completo, telefono)
     values ($1,$2,'DNI','00000001','Paciente Ejemplo A','+540000000001')`,
    [PACIENTE_A, TENANT_A],
  );
  await admin(
    `insert into ${SCHEMA_B}.pacientes(id, tenant_id, documento_tipo, documento_numero, nombre_completo)
     values ($1,$2,'DNI','00000002','Paciente Ejemplo B')`,
    [PACIENTE_B, TENANT_B],
  );
  // Paciente del tenant A sin ningún turno: no la puede ver ningún rol de agenda.
  await admin(
    `insert into ${SCHEMA_A}.pacientes(id, tenant_id, documento_tipo, documento_numero, nombre_completo)
     values ($1,$2,'DNI','00000003','Paciente Sin Turnos')`,
    [PACIENTE_SIN_TURNO, TENANT_A],
  );
  // Paciente que solo comparte agenda con A2: nunca aparece para A1.
  await admin(
    `insert into ${SCHEMA_A}.pacientes(id, tenant_id, documento_tipo, documento_numero, nombre_completo)
     values ($1,$2,'DNI','00000004','Paciente Solo A2')`,
    [PACIENTE_SOLO_A2, TENANT_A],
  );
  // Turnos futuros: A1 tiene uno propio, A2 otro, B1 uno en el tenant B.
  await admin(
    `insert into ${SCHEMA_A}.turnos(id, tenant_id, profesional_id, paciente_id, inicio, fin, estado, origen)
     values ($1,$2,$3,$4,'2099-01-05 12:00+00','2099-01-05 12:30+00','nuevo','web'),
            ($5,$2,$6,$4,'2099-01-06 12:00+00','2099-01-06 12:30+00','nuevo','web'),
            ($7,$2,$6,$8,'2099-01-08 12:00+00','2099-01-08 12:30+00','nuevo','web')`,
    [TURNO_A1, TENANT_A, PROF_A1, PACIENTE_A, TURNO_A2, PROF_A2, TURNO_SOLO_A2, PACIENTE_SOLO_A2],
  );
  await admin(
    `insert into ${SCHEMA_B}.turnos(id, tenant_id, profesional_id, paciente_id, inicio, fin, estado, origen)
     values ($1,$2,$3,$4,'2099-01-05 12:00+00','2099-01-05 12:30+00','nuevo','web')`,
    [TURNO_B1, TENANT_B, PROF_B1, PACIENTE_B],
  );
}, 120000);

afterAll(async () => {
  await cerrar();
});

describe('RLS turnos: lectura por rol', () => {
  it('profesional solo lee sus propios turnos', async () => {
    const filas = await comoRol(driver, profesional(TENANT_A, PROF_A1), (trx) =>
      trx.query<{ id: string }>('select id from turnos'),
    );
    expect(filas.map((f) => f.id)).toEqual([TURNO_A1]);
  });

  it('profesional solo lee pacientes con turnos propios', async () => {
    const deA1 = await comoRol(driver, profesional(TENANT_A, PROF_A1), (trx) =>
      trx.query<{ id: string }>('select id from pacientes'),
    );
    expect(deA1.map((f) => f.id)).toEqual([PACIENTE_A]);

    const deA2 = await comoRol(driver, profesional(TENANT_A, PROF_A2), (trx) =>
      trx.query<{ id: string }>('select id from pacientes order by id'),
    );
    expect(deA2.map((f) => f.id).sort()).toEqual([PACIENTE_A, PACIENTE_SOLO_A2].sort());
    expect(deA2.map((f) => f.id)).not.toContain(PACIENTE_SIN_TURNO);
  });

  it.each(['presidencia', 'secretaria'] as const)(
    '%s lee todos los turnos del tenant pero ninguno del otro tenant',
    async (rol) => {
      const settings = rol === 'presidencia' ? presidencia(TENANT_A) : secretaria(TENANT_A);
      const filas = await comoRol(driver, settings, (trx) =>
        trx.query<{ id: string }>('select id from turnos order by id'),
      );
      expect(filas.map((f) => f.id).sort()).toEqual([TURNO_A1, TURNO_A2, TURNO_SOLO_A2].sort());
    },
  );

  it('contexto público (sin rol) no lee ningún turno ni paciente', async () => {
    const turnos = await comoRol(driver, sinRol(TENANT_A), (trx) =>
      trx.query<{ id: string }>('select id from turnos'),
    );
    expect(turnos).toEqual([]);
    const pacientes = await comoRol(driver, sinRol(TENANT_A), (trx) =>
      trx.query<{ id: string }>('select id from pacientes'),
    );
    expect(pacientes).toEqual([]);
  });

  it('contexto público sí lee horarios y ocupaciones (disponibilidad)', async () => {
    const horarios = await comoRol(driver, sinRol(TENANT_A), (trx) =>
      trx.query('select id from horarios'),
    );
    expect(horarios.length).toBe(14);
    const ocupaciones = await comoRol(driver, sinRol(TENANT_A), (trx) =>
      trx.query('select id from ocupaciones_agenda'),
    );
    expect(ocupaciones.length).toBe(3);
  });
});

describe('RLS turnos: escritura solo del profesional dueño o sistema', () => {
  it('pacientes: sin INSERT/DELETE directo; UPDATE solo con vínculo de turno o historia (spec 6.8)', async () => {
    const contexto = profesional(TENANT_A, PROF_A1);
    // INSERT directo sigue prohibido: el alta es por la función SECURITY DEFINER.
    await expect(
      comoRol(driver, contexto, (trx) =>
        trx.query(
          `insert into pacientes(tenant_id, documento_tipo, documento_numero, nombre_completo)
           values ($1,'DNI','00000010','Paciente Directo')`,
          [TENANT_A],
        ),
      ),
    ).rejects.toThrow();
    // DELETE no está concedido a app_user en absoluto.
    await expect(
      comoRol(driver, contexto, (trx) =>
        trx.query('delete from pacientes where id = $1', [PACIENTE_A]),
      ),
    ).rejects.toThrow();
    // Etapa 4 (spec 6.8): UPDATE queda permitido al profesional vinculado por
    // turno o historia — es el canal del PATCH clínico de datos básicos.
    await comoRol(driver, contexto, (trx) =>
      trx.query('update pacientes set ocupacion = $1 where id = $2', [
        'Ocupación Ficticia',
        PACIENTE_A,
      ]),
    );
    const actualizado = await comoRol(driver, contexto, (trx) =>
      trx.query('select ocupacion from pacientes where id = $1', [PACIENTE_A]),
    );
    expect((actualizado[0] as { ocupacion: string }).ocupacion).toBe('Ocupación Ficticia');
    // Sin vínculo la política restrictiva filtra la fila: no se actualiza nada.
    await comoRol(driver, contexto, (trx) =>
      trx.query('update pacientes set ocupacion = $1 where id = $2', [
        'No Debe Aplicar',
        PACIENTE_SIN_TURNO,
      ]),
    );
    await comoRol(driver, contexto, (trx) =>
      trx.query('update pacientes set ocupacion = $1 where id = $2', [
        'Tampoco Debe Aplicar',
        PACIENTE_SOLO_A2,
      ]),
    );
    const intactos = await driver.consultarComoAdministrador(
      `select id, ocupacion from ${SCHEMA_A}.pacientes where id = any($1)`,
      [[PACIENTE_SIN_TURNO, PACIENTE_SOLO_A2]],
    );
    for (const fila of intactos as { ocupacion: string | null }[]) {
      expect(fila.ocupacion ?? null).not.toBe('No Debe Aplicar');
      expect(fila.ocupacion ?? null).not.toBe('Tampoco Debe Aplicar');
    }
  });

  it.each(['presidencia', 'secretaria'] as const)(
    '%s no puede insertar, actualizar ni borrar turnos (escritura institucional)',
    async (rol) => {
      const settings = rol === 'presidencia' ? presidencia(TENANT_A) : secretaria(TENANT_A);
      await expect(
        comoRol(driver, settings, (trx) =>
          trx.query(
            `insert into turnos(tenant_id, profesional_id, paciente_id, inicio, fin, estado, origen)
             values ($1,$2,$3,'2099-02-01 12:00+00','2099-02-01 12:30+00','nuevo','web')`,
            [TENANT_A, PROF_A1, PACIENTE_A],
          ),
        ),
      ).rejects.toThrow();
      // UPDATE/DELTE con política restrictiva filtran sin error: la fila queda
      // intacta, que es la denegación real.
      const actualizadas = await comoRol(driver, settings, (trx) =>
        trx.query<{ id: string }>(
          `update turnos set estado = 'cancelado' where id = $1 returning id`,
          [TURNO_A1],
        ),
      );
      expect(actualizadas).toEqual([]);
      const estado = await driver.consultarComoAdministrador<{ estado: string }>(
        `select estado from ${SCHEMA_A}.turnos where id = $1`,
        [TURNO_A1],
      );
      expect(estado[0].estado).toBe('nuevo');
      // DELETE ni siquiera está granteado a app_user: es un 42501 directo.
      await expect(
        comoRol(driver, settings, (trx) =>
          trx.query(`delete from turnos where id = $1`, [TURNO_A1]),
        ),
      ).rejects.toThrow();
    },
  );

  it('profesional no puede insertar turnos de otro profesional', async () => {
    await expect(
      comoRol(driver, profesional(TENANT_A, PROF_A1), (trx) =>
        trx.query(
          `insert into turnos(tenant_id, profesional_id, paciente_id, inicio, fin, estado, origen)
           values ($1,$2,$3,'2099-02-01 12:00+00','2099-02-01 12:30+00','nuevo','web')`,
          [TENANT_A, PROF_A2, PACIENTE_A],
        ),
      ),
    ).rejects.toThrow();
  });

  it('profesional no puede borrar horarios de otro profesional', async () => {
    const borradas = await comoRol(driver, profesional(TENANT_A, PROF_A1), (trx) =>
      trx.query<{ n: number }>(
        `with borrado as (
           delete from horarios where profesional_id = $1 returning id
         ) select count(*)::int as n from borrado`,
        [PROF_A2],
      ),
    );
    expect(borradas[0].n).toBe(0);
  });

  it('el contexto público no puede insertar horarios ni turnos', async () => {
    await expect(
      comoRol(driver, sinRol(TENANT_A), (trx) =>
        trx.query(
          `insert into horarios(tenant_id, profesional_id, dia_semana, hora_inicio_min, hora_fin_min, duracion_turno_minutos)
           values ($1,$2,1,600,660,30)`,
          [TENANT_A, PROF_A1],
        ),
      ),
    ).rejects.toThrow();
    await expect(
      comoRol(driver, sinRol(TENANT_A), (trx) =>
        trx.query(
          `insert into turnos(tenant_id, profesional_id, paciente_id, inicio, fin, estado, origen)
           values ($1,$2,$3,'2099-02-01 12:00+00','2099-02-01 12:30+00','nuevo','web')`,
          [TENANT_A, PROF_A1, PACIENTE_A],
        ),
      ),
    ).rejects.toThrow();
  });

  it('sistema sí puede escribir turnos (canal del worker)', async () => {
    const filas = await comoRol(driver, sistema(TENANT_A), (trx) =>
      trx.query<{ estado: string }>(
        `update turnos set estado = 'cancelado' where id = $1 returning estado`,
        [TURNO_A1],
      ),
    );
    expect(filas[0].estado).toBe('cancelado');
  });
});

describe('RLS turnos: aislamiento entre tenants', () => {
  it('el turno del tenant B no existe para el profesional del tenant A', async () => {
    const filas = await comoRol(driver, profesional(TENANT_A, PROF_A1), (trx) =>
      trx.query<{ id: string }>('select id from turnos where id = $1', [TURNO_B1]),
    );
    expect(filas).toEqual([]);
  });

  it('el profesional de B solo ve su propio turno', async () => {
    const filas = await comoRol(driver, profesional(TENANT_B, PROF_B1), (trx) =>
      trx.query<{ id: string }>('select id from turnos'),
    );
    expect(filas.map((f) => f.id)).toEqual([TURNO_B1]);
  });

  it('reservar_turno corre como definer en el contexto público y habilita solo lectura propia', async () => {
    const turnoId = await comoRol(driver, sinRol(TENANT_A), (trx) =>
      trx.query<{ reservar_turno: string }>(
        `select reservar_turno($1,'DNI','00000009','Paciente Ejemplo','+540000000009',
                              '2099-01-07 12:00+00','2099-01-07 12:30+00','web',null,null) as reservar_turno`,
        [PROF_A1],
      ),
    );
    expect(turnoId[0].reservar_turno).toBeTruthy();

    const pacientesDeA1 = await comoRol(driver, profesional(TENANT_A, PROF_A1), (trx) =>
      trx.query<{ documento_numero: string }>(
        `select documento_numero from pacientes where documento_numero = '00000009'`,
      ),
    );
    expect(pacientesDeA1).toHaveLength(1);
    const pacientesDeA2 = await comoRol(driver, profesional(TENANT_A, PROF_A2), (trx) =>
      trx.query<{ documento_numero: string }>(
        `select documento_numero from pacientes where documento_numero = '00000009'`,
      ),
    );
    expect(pacientesDeA2).toEqual([]);
  });
});
