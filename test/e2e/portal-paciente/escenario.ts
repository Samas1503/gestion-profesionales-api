/**
 * Escenario ficticio del portal del paciente (HU-2.15 a HU-2.20).
 * Datos inventados: DNI 3xxxxxxx, teléfonos +5493884xxxxxx, «Ejemplo».
 * Se inserta como administrador porque las tablas tienen RLS FORCE; los datos
 * de negocio viven en el schema tenant_<slug_seguro>_<uuid12> (ADR 0020).
 */
import { createHash } from 'node:crypto';
import { PgliteDriver } from '../../../src/database/drivers/pglite.driver';
import { nombreSchemaTenant } from '../../../src/database/provisionamiento/schema-nombre';
import { insertarTenantFicticio } from '../../helpers';
import {
  TENANT_DEMO_B_ID,
  TENANT_DEMO_B_SLUG,
  TENANT_DEMO_ID,
  TENANT_DEMO_SLUG,
} from '../../../src/modules/auth/drivers/usuarios-dev';

export const SLUG = 'colegio-podologos-jujuy';
export const SLUG_B = 'colegio-demo-b';
export const TENANT_B_ID = TENANT_DEMO_B_ID;
export { TENANT_DEMO_ID };

export const SCHEMA_DEMO = nombreSchemaTenant(TENANT_DEMO_ID, TENANT_DEMO_SLUG);
export const SCHEMA_DEMO_B = nombreSchemaTenant(TENANT_DEMO_B_ID, TENANT_DEMO_B_SLUG);

/** Profesional habilitado con agenda todos los días 09:00–13:00 (local), turnos de 30 min. */
export const PROF_ANA = '31000000-0000-4000-8000-000000000001';
/** Profesional del tenant B (aislamiento entre slugs). */
export const PROF_B1 = '31000000-0000-4000-8000-000000000101';

/** Paciente con teléfono en turnos previos: el OTP se encola por WhatsApp. */
export const DOC_MARTA = '30111222';
export const TEL_MARTA = '+5493884000000';
/** Paciente sin teléfono: el OTP se guarda pero no se encola (respuesta idéntica). */
export const DOC_SIN_TEL = '30222333';
/** Paciente de otro documento: sus turnos son invisibles para el token de Marta. */
export const DOC_LUIS = '30999888';
export const TEL_LUIS = '+5493884111111';
/** Documento inexistente: anti-enumeración. */
export const DOC_INEXISTENTE = '30555666';

export const PAC_MARTA = '42000000-0000-4000-8000-000000000001';
export const PAC_SIN_TEL = '42000000-0000-4000-8000-000000000002';
export const PAC_LUIS = '42000000-0000-4000-8000-000000000003';

/** Turnos sembrados (ids fijos para las aserciones). */
export const TURNO_LISTA = '43000000-0000-4000-8000-000000000001';
export const TURNO_CANCELAR = '43000000-0000-4000-8000-000000000002';
export const TURNO_REPROGRAMAR = '43000000-0000-4000-8000-000000000003';
export const TURNO_LUIS = '43000000-0000-4000-8000-000000000004';
export const TURNO_ACCION_CONFIRMAR = '43000000-0000-4000-8000-000000000005';
export const TURNO_ACCION_REPROGRAMAR = '43000000-0000-4000-8000-000000000006';
export const TURNO_ACCION_VENCIDO = '43000000-0000-4000-8000-000000000007';

/** Tokens crudos conocidos solo por el test: en base se guarda sha256. */
export const TOKEN_CONFIRMAR =
  'tok-conf-4f8a2c1e9b7d4350a6f1e2c8d3b4a5f6e7c8d9e0f1a2b3c4d5e6f7a8b9c0d1e2';
export const TOKEN_REPROGRAMAR =
  'tok-repr-1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1';
export const TOKEN_REPRO_OCUPADO =
  'tok-repr2-2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2';
export const TOKEN_VENCIDO =
  'tok-venc-9e8d7c6b5a4f3e2d1c0b9a8f7e6d5c4b3a2f1e0d9c8b7a6f5e4d3c2b1a09f8e';
export const TOKEN_INEXISTENTE = 'tok-fantasma-que-no-existe-en-base';

function hashAccion(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

async function q(driver: PgliteDriver, sql: string, params: unknown[] = []): Promise<void> {
  await driver.consultarComoAdministrador(sql, params);
}

async function insertarProfesional(
  driver: PgliteDriver,
  schema: string,
  e: { id: string; tenantId: string; nombreCompleto: string; matricula: string; estado: string },
): Promise<void> {
  const [nombre, apellido] = e.nombreCompleto.split(' ');
  await q(
    driver,
    `insert into "${schema}".profesionales(
       id, tenant_id, user_id, nombre_completo, matricula, estado_habilitacion, datos,
       nombre, apellido, fecha_alta_matricula, foto_url, especialidades, lugar_atencion
     ) values ($1,$2,null,$3,$4,$5,'{"cohorte":"ficticia"}'::jsonb,$6,$7,'2020-01-15',null,$8::text[],$9)`,
    [
      e.id,
      e.tenantId,
      e.nombreCompleto,
      e.matricula,
      e.estado,
      nombre,
      apellido,
      ['Podología general'],
      'Consultorio Ejemplo 1',
    ],
  );
}

/** Paciente con documento normalizado (RN-2.5) y teléfono E.164 ficticio. */
async function insertarPaciente(
  driver: PgliteDriver,
  e: { id: string; documento: string; nombre: string; telefono: string | null },
): Promise<void> {
  await q(
    driver,
    `insert into "${SCHEMA_DEMO}".pacientes(tenant_id, id, documento_tipo, documento_numero, nombre_completo, telefono)
     values ($1,$2,'DNI',$3,$4,$5)`,
    [TENANT_DEMO_ID, e.id, e.documento, e.nombre, e.telefono],
  );
}

/**
 * Inserta un turno en un hueco EXACTO de disponibilidad: el trigger crea la
 * ocupación, así que ese hueco deja de estar libre para disponibilidad/reprogramar.
 */
async function insertarTurnoEnHueco(
  driver: PgliteDriver,
  e: {
    id: string;
    pacienteId: string;
    indiceHueco: number;
    estado?: string;
    telefono?: string | null;
  },
): Promise<void> {
  await q(
    driver,
    `insert into "${SCHEMA_DEMO}".turnos(
       id, tenant_id, profesional_id, paciente_id, inicio, fin, estado, origen, telefono_contacto
     )
     select $1, $2, $3, $4, h.inicio, h.fin, $5, 'admin', $6
       from "${SCHEMA_DEMO}".disponibilidad($3::uuid, now(), now() + interval '7 days') h
      order by h.inicio
      offset $7 limit 1`,
    [
      e.id,
      TENANT_DEMO_ID,
      PROF_ANA,
      e.pacienteId,
      e.estado ?? 'nuevo',
      e.telefono ?? null,
      e.indiceHueco,
    ],
  );
}

async function insertarAccion(
  driver: PgliteDriver,
  e: { turnoId: string; accion: 'confirmar' | 'reprogramar'; token: string; expiraEn: string },
): Promise<void> {
  await q(
    driver,
    `insert into "${SCHEMA_DEMO}".acciones_turno(tenant_id, turno_id, accion, token_hash, expira_en)
     values ($1,$2,$3,$4,$5)`,
    [TENANT_DEMO_ID, e.turnoId, e.accion, hashAccion(e.token), e.expiraEn],
  );
}

/** Huecos libres actuales de Ana (el test elige destinos de reprogramación reales). */
export async function huecosLibres(
  driver: PgliteDriver,
): Promise<{ inicio: string; fin: string }[]> {
  const filas = await driver.consultarComoAdministrador<{ inicio: string; fin: string }>(
    `select inicio, fin from "${SCHEMA_DEMO}".disponibilidad($1::uuid, now(), now() + interval '7 days') order by inicio`,
    [PROF_ANA],
  );
  return filas.map((f) => ({
    inicio: new Date(f.inicio).toISOString(),
    fin: new Date(f.fin).toISOString(),
  }));
}

/** Código OTP que quedó encolado (payload de la notificación, canal de envío real). */
export async function ultimoCodigoOtp(driver: PgliteDriver): Promise<string | null> {
  const filas = await driver.consultarComoAdministrador<{ codigo: string | null }>(
    `select payload->>'codigo' as codigo
       from "${SCHEMA_DEMO}".notificaciones
      where plantilla = 'otp'
      order by created_at desc
      limit 1`,
  );
  return filas[0]?.codigo ?? null;
}

export async function contarNotificacionesOtp(driver: PgliteDriver): Promise<number> {
  const filas = await driver.consultarComoAdministrador<{ n: string }>(
    `select count(*)::text as n from "${SCHEMA_DEMO}".notificaciones where plantilla = 'otp'`,
  );
  return Number(filas[0]?.n ?? 0);
}

export async function estadoTurno(driver: PgliteDriver, turnoId: string): Promise<string | null> {
  const filas = await driver.consultarComoAdministrador<{ estado: string }>(
    `select estado from "${SCHEMA_DEMO}".turnos where id = $1`,
    [turnoId],
  );
  return filas[0]?.estado ?? null;
}

export async function prepararEscenarioPortalPaciente(driver: PgliteDriver): Promise<void> {
  // Alta + provisión de los dos schemas tenant (ADR 0020).
  await insertarTenantFicticio(driver, { id: TENANT_DEMO_ID, slug: SLUG, nombre: 'Colegio Demo' });
  await insertarTenantFicticio(driver, {
    id: TENANT_DEMO_B_ID,
    slug: SLUG_B,
    nombre: 'Colegio Demo B',
  });

  await insertarProfesional(driver, SCHEMA_DEMO, {
    id: PROF_ANA,
    tenantId: TENANT_DEMO_ID,
    nombreCompleto: 'Ana Ejemplo',
    matricula: 'MP-0001',
    estado: 'habilitado',
  });
  await insertarProfesional(driver, SCHEMA_DEMO_B, {
    id: PROF_B1,
    tenantId: TENANT_DEMO_B_ID,
    nombreCompleto: 'Ana Ejemplo',
    matricula: 'MP-0009',
    estado: 'habilitado',
  });

  // Franjas 1..7 (lunes a domingo) 09:00–13:00 local con turnos de 30 minutos:
  // 8 huecos por día, suficientes para los 7 turnos sembrados y los destinos.
  for (let dia = 1; dia <= 7; dia += 1) {
    await q(
      driver,
      `insert into "${SCHEMA_DEMO}".horarios(
         tenant_id, profesional_id, dia_semana, hora_inicio_min, hora_fin_min, duracion_turno_minutos
       ) values ($1,$2,$3,540,780,30)`,
      [TENANT_DEMO_ID, PROF_ANA, dia],
    );
  }
  // Una franja en B para que el tenant tenga agenda (aislamiento del SSE/404).
  await q(
    driver,
    `insert into "${SCHEMA_DEMO_B}".horarios(
       tenant_id, profesional_id, dia_semana, hora_inicio_min, hora_fin_min, duracion_turno_minutos
     ) values ($1,$2,1,540,780,30)`,
    [TENANT_DEMO_B_ID, PROF_B1],
  );

  await insertarPaciente(driver, {
    id: PAC_MARTA,
    documento: DOC_MARTA,
    nombre: 'Marta Ejemplo',
    telefono: TEL_MARTA,
  });
  await insertarPaciente(driver, {
    id: PAC_SIN_TEL,
    documento: DOC_SIN_TEL,
    nombre: 'Nadia Ejemplo',
    telefono: null,
  });
  await insertarPaciente(driver, {
    id: PAC_LUIS,
    documento: DOC_LUIS,
    nombre: 'Luis Ejemplo',
    telefono: TEL_LUIS,
  });

  // Turnos de Marta en huecos consecutivos a partir del índice 8: con 8 huecos
  // por día eso los ubica mañana o más adelante, así ninguna operación válida
  // vence por `inicio > now()` en medio de la corrida. El de Luis ocupa el
  // hueco que se usa como destino ocupado en el test 409.
  await insertarTurnoEnHueco(driver, {
    id: TURNO_LISTA,
    pacienteId: PAC_MARTA,
    indiceHueco: 8,
    telefono: TEL_MARTA,
  });
  await insertarTurnoEnHueco(driver, {
    id: TURNO_CANCELAR,
    pacienteId: PAC_MARTA,
    indiceHueco: 8,
    telefono: TEL_MARTA,
  });
  await insertarTurnoEnHueco(driver, {
    id: TURNO_REPROGRAMAR,
    pacienteId: PAC_MARTA,
    indiceHueco: 8,
    telefono: TEL_MARTA,
  });
  await insertarTurnoEnHueco(driver, {
    id: TURNO_ACCION_CONFIRMAR,
    pacienteId: PAC_MARTA,
    indiceHueco: 8,
    telefono: TEL_MARTA,
  });
  await insertarTurnoEnHueco(driver, {
    id: TURNO_ACCION_REPROGRAMAR,
    pacienteId: PAC_MARTA,
    indiceHueco: 8,
    telefono: TEL_MARTA,
  });
  await insertarTurnoEnHueco(driver, {
    id: TURNO_ACCION_VENCIDO,
    pacienteId: PAC_MARTA,
    indiceHueco: 8,
    telefono: TEL_MARTA,
  });
  await insertarTurnoEnHueco(driver, {
    id: TURNO_LUIS,
    pacienteId: PAC_LUIS,
    indiceHueco: 8,
    telefono: TEL_LUIS,
  });

  // Enlaces firmados: confirmar y reprogramar vigentes + uno vencido.
  await insertarAccion(driver, {
    turnoId: TURNO_ACCION_CONFIRMAR,
    accion: 'confirmar',
    token: TOKEN_CONFIRMAR,
    expiraEn: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
  });
  await insertarAccion(driver, {
    turnoId: TURNO_ACCION_REPROGRAMAR,
    accion: 'reprogramar',
    token: TOKEN_REPROGRAMAR,
    expiraEn: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
  });
  // Segundo enlace de reprogramar sobre el mismo turno: el test 409 lo usa tras
  // consumir el primero, sin necesidad de otro turno.
  await insertarAccion(driver, {
    turnoId: TURNO_ACCION_REPROGRAMAR,
    accion: 'reprogramar',
    token: TOKEN_REPRO_OCUPADO,
    expiraEn: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
  });
  await insertarAccion(driver, {
    turnoId: TURNO_ACCION_VENCIDO,
    accion: 'confirmar',
    token: TOKEN_VENCIDO,
    expiraEn: new Date(Date.now() - 60 * 1000).toISOString(),
  });
}
