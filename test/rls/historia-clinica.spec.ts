/**
 * RLS del núcleo clínico (etapa 4 §6/§9, orden de implementación):
 * - el dato clínico pertenece al profesional tratante: otro profesional del
 *   mismo tenant no ve ni toca historias, encuentros, entradas, respuestas,
 *   filas hc_*, consentimientos ni afecciones;
 * - secretaría, presidencia, tesorería, paciente y el contexto sin rol no
 *   leen nada clínico a nivel SQL;
 * - el aislamiento por tenant se mantiene aun con ids conocidos;
 * - las tablas del registro son append-only para app_user: no hay UPDATE ni
 *   DELETE por permiso y los triggers refuerzan la inmutabilidad.
 */
import { randomUUID } from 'node:crypto';
import { PgliteDriver } from '../../src/database/drivers/pglite.driver';
import {
  comoRol,
  crearBaseRls,
  profesional,
  presidencia,
  secretaria,
  tesoreria,
  paciente,
  sinRol,
  SCHEMA_A,
  SCHEMA_B,
  PROF_A1,
  PROF_A2,
  PROF_B1,
  TENANT_A,
  TENANT_B,
} from './util-rls';

let driver: PgliteDriver;
let cerrar: () => Promise<void>;

const PACIENTE_A = randomUUID();
const HISTORIA_A1 = randomUUID();
const ENCUENTRO_A1 = randomUUID();
const ENTRADA_A1 = randomUUID();
const PACIENTE_B = randomUUID();
const HISTORIA_B1 = randomUUID();

async function admin(sql: string, params: unknown[] = []): Promise<void> {
  await driver.consultarComoAdministrador(sql, params);
}

async function contar(
  settings: Parameters<typeof comoRol>[1],
  sql: string,
  params: unknown[] = [],
) {
  return comoRol(driver, settings, async (trx) => {
    const filas = await trx.query<{ total: number }>(sql, params);
    return filas[0]?.total ?? 0;
  });
}

beforeAll(async () => {
  const base = await crearBaseRls();
  driver = base.driver;
  cerrar = base.cerrar;

  // paciente e historia propios de A1 en el tenant A
  await admin(
    `insert into ${SCHEMA_A}.pacientes(id, tenant_id, documento_tipo, documento_numero, nombre_completo)
     values ($1,$2,'DNI','00000011','Paciente Clínico Ficticio')`,
    [PACIENTE_A, TENANT_A],
  );
  await admin(
    `insert into ${SCHEMA_A}.historias_clinicas(id, tenant_id, paciente_id, profesional_id)
     values ($1,$2,$3,$4)`,
    [HISTORIA_A1, TENANT_A, PACIENTE_A, PROF_A1],
  );
  // versión publicada mínima para el encuentro (la semilla ya trae una, se reutiliza)
  const version = await driver.consultarComoAdministrador<{ id: string }>(
    `select v.id from ${SCHEMA_A}.plantilla_hc_versiones v
     join ${SCHEMA_A}.plantillas_hc p on p.id = v.plantilla_id
     where p.codigo = 'podologia-jujuy' and v.estado = 'publicada'`,
  );
  await admin(
    `insert into ${SCHEMA_A}.encuentros(id, tenant_id, historia_id, profesional_id, tipo, motivo, plantilla_version_id)
     values ($1,$2,$3,$4,'evaluacion_inicial','Motivo ficticio',$5)`,
    [ENCUENTRO_A1, TENANT_A, HISTORIA_A1, PROF_A1, version[0].id],
  );
  await admin(
    `insert into ${SCHEMA_A}.entradas_historia(id, tenant_id, historia_id, profesional_id, nota)
     values ($1,$2,$3,$4,'Nota ficticia')`,
    [ENTRADA_A1, TENANT_A, HISTORIA_A1, PROF_A1],
  );
  await admin(
    `insert into ${SCHEMA_A}.hc_respuestas(tenant_id, encuentro_id, plantilla_version_id, respuestas, actualizado_por)
     values ($1,$2,$3,'{}'::jsonb,$4)`,
    [TENANT_A, ENCUENTRO_A1, version[0].id, PROF_A1],
  );

  // paciente e historia del tenant B para el contraste de aislamiento
  await admin(
    `insert into ${SCHEMA_B}.pacientes(id, tenant_id, documento_tipo, documento_numero, nombre_completo)
     values ($1,$2,'DNI','00000012','Paciente B Ficticio')`,
    [PACIENTE_B, TENANT_B],
  );
  await admin(
    `insert into ${SCHEMA_B}.historias_clinicas(id, tenant_id, paciente_id, profesional_id)
     values ($1,$2,$3,$4)`,
    [HISTORIA_B1, TENANT_B, PACIENTE_B, PROF_B1],
  );
}, 120000);

afterAll(async () => {
  await cerrar();
});

describe('propiedad clínica del profesional tratante', () => {
  it('el profesional dueño lee su historia, encuentros, entradas y respuestas', async () => {
    const propio = profesional(TENANT_A, PROF_A1);
    expect(
      await contar(propio, `select count(*)::int as total from historias_clinicas where id = $1`, [
        HISTORIA_A1,
      ]),
    ).toBe(1);
    expect(
      await contar(propio, `select count(*)::int as total from encuentros where id = $1`, [
        ENCUENTRO_A1,
      ]),
    ).toBe(1);
    expect(
      await contar(propio, `select count(*)::int as total from entradas_historia where id = $1`, [
        ENTRADA_A1,
      ]),
    ).toBe(1);
    expect(
      await contar(
        propio,
        `select count(*)::int as total from hc_respuestas where encuentro_id = $1`,
        [ENCUENTRO_A1],
      ),
    ).toBe(1);
  });

  it('otro profesional del mismo tenant no ve nada clínico', async () => {
    const ajeno = profesional(TENANT_A, PROF_A2);
    for (const [tabla, extra] of [
      ['historias_clinicas', ''],
      ['encuentros', ''],
      ['entradas_historia', ''],
      ['hc_respuestas', ''],
      ['hc_diagnosticos', ''],
      ['hc_antecedentes', ''],
      ['consentimientos', ''],
      ['afecciones_eventos', ''],
      ['firmas', ''],
    ] as const) {
      expect(
        await contar(ajeno, `select count(*)::int as total from ${tabla} where true ${extra}`),
      ).toBe(0);
    }
  });

  it('otro profesional no puede insertar en la historia ajena a nivel SQL', async () => {
    const ajeno = profesional(TENANT_A, PROF_A2);
    await expect(
      comoRol(driver, ajeno, async (trx) => {
        await trx.query(
          `insert into entradas_historia(tenant_id, historia_id, profesional_id, nota)
           values ((select app.current_tenant_id()), $1, $2, 'intento')`,
          [HISTORIA_A1, PROF_A2],
        );
      }),
    ).rejects.toThrow();
  });
});

describe('roles no clínicos no leen nada clínico', () => {
  it('secretaría, presidencia, tesorería, paciente y sin rol no ven historias ni encuentros', async () => {
    for (const settings of [
      secretaria(TENANT_A),
      presidencia(TENANT_A),
      tesoreria(TENANT_A),
      paciente(TENANT_A),
      sinRol(TENANT_A),
    ]) {
      expect(await contar(settings, `select count(*)::int as total from historias_clinicas`)).toBe(
        0,
      );
      expect(await contar(settings, `select count(*)::int as total from encuentros`)).toBe(0);
      expect(await contar(settings, `select count(*)::int as total from entradas_historia`)).toBe(
        0,
      );
      expect(await contar(settings, `select count(*)::int as total from hc_respuestas`)).toBe(0);
    }
  });

  it('la administración lee plantillas pero jamás datos clínicos', async () => {
    // administrador_institucion no existe como settings clínico: cualquier rol
    // no profesional ya quedó cubierto arriba; acá se verifica que las tablas
    // de configuración clínica sí son legibles para operar plantillas.
    const staff = secretaria(TENANT_A);
    const plantillas = await contar(staff, `select count(*)::int as total from plantillas_hc`);
    expect(plantillas).toBeGreaterThan(0);
  });
});

describe('aislamiento por tenant', () => {
  it('el profesional del tenant B no ve la historia del tenant A aunque use el id', async () => {
    const b = profesional(TENANT_B, PROF_B1);
    expect(
      await contar(b, `select count(*)::int as total from historias_clinicas where id = $1`, [
        HISTORIA_A1,
      ]),
    ).toBe(0);
    // y sí ve la propia
    expect(
      await contar(b, `select count(*)::int as total from historias_clinicas where id = $1`, [
        HISTORIA_B1,
      ]),
    ).toBe(1);
  });

  it('no se puede insertar una historia referenciando paciente de otro tenant', async () => {
    await expect(
      admin(
        `insert into ${SCHEMA_A}.historias_clinicas(tenant_id, paciente_id, profesional_id)
         values ($1,$2,$3)`,
        [TENANT_A, PACIENTE_B, PROF_A1],
      ),
    ).rejects.toThrow();
  });
});

describe('append-only a nivel SQL', () => {
  it('UPDATE y DELETE del registro clínico están denegados para app_user', async () => {
    const propio = profesional(TENANT_A, PROF_A1);
    for (const tabla of [
      'entradas_historia',
      'fichas_graficas',
      'historias_clinicas',
      'hc_diagnosticos',
      'hc_antecedentes',
      'afecciones_eventos',
    ]) {
      await expect(
        comoRol(driver, propio, async (trx) => {
          await trx.query(`update ${tabla} set profesional_id = profesional_id where true`);
        }),
      ).rejects.toThrow();
      await expect(
        comoRol(driver, propio, async (trx) => {
          await trx.query(`delete from ${tabla} where true`);
        }),
      ).rejects.toThrow();
    }
  });

  it('el trigger impide mutar encuentros cerrados aun con privilegio de owner', async () => {
    await admin(
      `update ${SCHEMA_A}.encuentros set estado = 'cerrado', cerrado_en = now() where id = $1`,
      [ENCUENTRO_A1],
    );
    await expect(
      admin(`update ${SCHEMA_A}.encuentros set motivo = 'mutado' where id = $1`, [ENCUENTRO_A1]),
    ).rejects.toThrow();
  });
});
