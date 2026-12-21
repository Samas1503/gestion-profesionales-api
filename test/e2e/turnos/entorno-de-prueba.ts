/**
 * Escenario ficticio de la agenda de turnos (etapa 2). Parte del escenario de
 * profesionales (legajos Ana/Bruno/Carla + membresías dev) y agrega:
 *   - PROF_A4 «Delfina Ejemplo»: segunda habilitada con franjas propias.
 *   - Horarios semanales para PROF_A1, PROF_A4 y PROF_B1 (los únicos que la
 *     ficha pública lista como «con agenda»).
 *   - Membresía de profesional-b en el tenant B y su legajo (RLS/aislamiento).
 * Todos los datos son inventados; los inserta el rol de administración porque
 * las tablas tenant llevan RLS FORCE.
 */
import { INestApplication } from '@nestjs/common';
import { PgliteDriver } from '../../../src/database/drivers/pglite.driver';
import { USUARIOS_DEV, TENANT_DEMO_ID } from '../../../src/modules/auth/drivers/usuarios-dev';
import { crearBaseDePrueba } from '../../helpers/base-de-prueba';
import { crearAppDePrueba } from '../../helpers/app-de-prueba';
import {
  prepararEscenarioProfesionales,
  SCHEMA_A,
  SCHEMA_B,
  PROF_A1,
  PROF_A2,
  PROF_A3,
  PROF_B1,
} from '../profesionales/helpers-profesionales';
import { TENANT_DEMO_B_ID } from '../../../src/modules/auth/drivers/usuarios-dev';

export { PROF_A1, PROF_A2, PROF_A3, PROF_B1, SCHEMA_A, SCHEMA_B };
export const PROF_A4 = '30000000-0000-4000-8000-000000000004';
export const SLUG_A = 'colegio-podologos-jujuy';
export const SLUG_B = 'colegio-demo-b';

/** «Hoy» y «hoy + n» en la zona del tenant demo (America/Argentina/Jujuy). */
export function fechaTenant(sumDias = 0, base = new Date()): string {
  const partes = new Intl.DateTimeFormat('en', {
    timeZone: 'America/Argentina/Jujuy',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(base);
  const valor = (t: string) => partes.find((p) => p.type === t)?.value ?? '';
  const dia = new Date(`${valor('year')}-${valor('month')}-${valor('day')}T00:00:00Z`);
  dia.setUTCDate(dia.getUTCDate() + sumDias);
  return dia.toISOString().slice(0, 10);
}

async function q(driver: PgliteDriver, sql: string, params: unknown[] = []): Promise<void> {
  await driver.consultarComoAdministrador(sql, params);
}

/** Franjas semanales completas: todo día 09:00–13:00 con turnos de 30 minutos. */
async function insertarHorarios(
  driver: PgliteDriver,
  schema: string,
  tenantId: string,
  profesionalId: string,
  horaInicioMin = 540,
  horaFinMin = 780,
  duracion = 30,
): Promise<void> {
  for (let dia = 1; dia <= 7; dia += 1) {
    await q(
      driver,
      `insert into ${schema}.horarios(
         tenant_id, profesional_id, dia_semana, hora_inicio_min, hora_fin_min, duracion_turno_minutos
       ) values ($1,$2,$3,$4,$5,$6)`,
      [tenantId, profesionalId, dia, horaInicioMin, horaFinMin, duracion],
    );
  }
}

export async function prepararEscenarioTurnos(driver: PgliteDriver): Promise<void> {
  await prepararEscenarioProfesionales(driver);

  // Segunda habilitada del tenant A con agenda propia (para HU-2.1 y para
  // verificar que el profesional no ve turnos ajenos).
  await q(
    driver,
    `insert into ${SCHEMA_A}.profesionales(
       id, tenant_id, user_id, nombre_completo, matricula, estado_habilitacion, datos,
       nombre, apellido, fecha_alta_matricula, foto_url, especialidades, lugar_atencion
     ) values ($1,$2,null,'Delfina Ejemplo','MP-0004','habilitado','{}'::jsonb,
               'Delfina','Ejemplo','2021-03-01',null,$3::text[],'Consultorio Ejemplo 4')`,
    [PROF_A4, TENANT_DEMO_ID, ['Podología general']],
  );

  // profesional-b vive en el tenant B: membresía + legajo vinculado por user_id.
  await q(
    driver,
    `insert into public.usuarios(id, auth_proveedor, nombre_visible, estado)
     values ($1,'dev','Usuario Ejemplo','activo') on conflict (id) do nothing`,
    [USUARIOS_DEV['profesional-b']],
  );
  await q(
    driver,
    `insert into public.usuario_institucion(tenant_id, user_id, estado_validacion)
     values ($1,$2,'validado') on conflict (tenant_id, user_id) do nothing`,
    [TENANT_DEMO_B_ID, USUARIOS_DEV['profesional-b']],
  );
  await q(
    driver,
    'insert into public.membresias(tenant_id,user_id,rol) values($1,$2,$3) on conflict do nothing',
    [TENANT_DEMO_B_ID, USUARIOS_DEV['profesional-b'], 'profesional'],
  );
  await q(driver, `update ${SCHEMA_B}.profesionales set user_id = $2 where id = $1`, [
    PROF_B1,
    USUARIOS_DEV['profesional-b'],
  ]);

  // Franjas: A1 mañana 30 min, A4 tarde 60 min, B1 mañana 30 min.
  await insertarHorarios(driver, SCHEMA_A, TENANT_DEMO_ID, PROF_A1);
  await insertarHorarios(driver, SCHEMA_A, TENANT_DEMO_ID, PROF_A4, 840, 1080, 60);
  await insertarHorarios(driver, SCHEMA_B, TENANT_DEMO_B_ID, PROF_B1);
}

export async function crearAppTurnos(): Promise<{
  app: INestApplication;
  driver: PgliteDriver;
  cerrar: () => Promise<void>;
}> {
  const base = await crearBaseDePrueba();
  await prepararEscenarioTurnos(base.driver);
  const prueba = await crearAppDePrueba({ driver: base.driver });
  return {
    app: prueba.app,
    driver: base.driver,
    cerrar: async () => {
      await prueba.cerrar();
      await base.cerrar();
    },
  };
}
