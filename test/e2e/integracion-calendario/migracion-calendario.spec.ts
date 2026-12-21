// Smoke de la línea de migraciones de la integración Google Calendar:
// la migración global crea public.ruteo_oauth_calendario y el template tenant
// las 4 tablas con RLS, los únicos parciales, las funciones definer y el
// trigger del outbox sobre turnos. Corre en PGlite con los helpers de ADR 0020.
import { nombreSchemaTenant } from '../../../src/database/provisionamiento/schema-nombre';
import { PgliteDriver } from '../../../src/database/drivers/pglite.driver';
import {
  crearBaseDePrueba,
  insertarMembresia,
  insertarTenantFicticio,
} from '../../helpers/base-de-prueba';
import { TENANT_DEMO_ID, USUARIOS_DEV } from '../../../src/modules/auth/drivers/usuarios-dev';

const TENANT = { id: TENANT_DEMO_ID, slug: 'colegio-podologos-jujuy', nombre: 'Colegio Demo' };
const SCHEMA = nombreSchemaTenant(TENANT.id, TENANT.slug);
const PROF = '30000000-0000-4000-8000-0000000000c1';

describe('migración calendario (global + tenant)', () => {
  let driver: PgliteDriver;
  let cerrar: () => Promise<void>;

  const q = async <T = Record<string, unknown>>(sql: string, params: unknown[] = []) =>
    driver.consultarComoAdministrador<T>(sql, params);

  beforeAll(async () => {
    ({ driver, cerrar } = await crearBaseDePrueba());
    await insertarTenantFicticio(driver, TENANT);
    await insertarMembresia(driver, {
      tenantId: TENANT.id,
      userId: USUARIOS_DEV.profesional,
      rol: 'profesional',
    });
    await q(
      `insert into ${SCHEMA}.profesionales(
         id, tenant_id, user_id, nombre_completo, matricula, estado_habilitacion,
         datos, nombre, apellido, fecha_alta_matricula
       ) values ($1,$2,$3,'Ana Ejemplo','MP-CAL-1','habilitado','{}'::jsonb,'Ana','Ejemplo','2020-01-15')`,
      [PROF, TENANT.id, USUARIOS_DEV.profesional],
    );
  }, 120000);

  afterAll(async () => {
    await cerrar();
  });

  it('crea el índice público de ruteo con RLS forzada', async () => {
    const tablas = await q<{ tablename: string; rowsecurity: boolean; forcerowsecurity: boolean }>(
      `select c.relname as tablename, c.relrowsecurity as rowsecurity, c.relforcerowsecurity as forcerowsecurity
         from pg_class c join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public' and c.relname = 'ruteo_oauth_calendario'`,
    );
    expect(tablas).toHaveLength(1);
    expect(tablas[0].rowsecurity).toBe(true);
    expect(tablas[0].forcerowsecurity).toBe(true);
  });

  it('crea las 4 tablas del anexo con RLS forzada y borrado lógico donde corresponde', async () => {
    const tablas = await q<{ nombre: string; eliminado: boolean }>(
      `select c.relname as nombre,
              exists (select 1 from pg_attribute a where a.attrelid = c.oid
                        and a.attname = 'eliminado_en' and not a.attisdropped) as eliminado
         from pg_class c join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = $1
          and c.relname in ('conexiones_calendario','conexiones_calendario_secretos',
                            'oauth_inicios_calendario','sincronizaciones_calendario')
          and c.relrowsecurity and c.relforcerowsecurity
        order by 1`,
      [SCHEMA],
    );
    expect(tablas).toEqual([
      { nombre: 'conexiones_calendario', eliminado: true },
      { nombre: 'conexiones_calendario_secretos', eliminado: false },
      { nombre: 'oauth_inicios_calendario', eliminado: false },
      { nombre: 'sincronizaciones_calendario', eliminado: true },
    ]);
  });

  it('exige una sola conexión vigente y una sola pendiente por turno', async () => {
    const indices = await q<{ indexname: string }>(
      `select indexname from pg_indexes where schemaname = $1
        and indexname in ('conexiones_calendario_vigente_uk','sincronizaciones_pendiente_uk','oauth_inicios_vigente_uk')
        order by 1`,
      [SCHEMA],
    );
    expect(indices.map((i) => i.indexname)).toEqual([
      'conexiones_calendario_vigente_uk',
      'oauth_inicios_vigente_uk',
      'sincronizaciones_pendiente_uk',
    ]);
  });

  it('el trigger de turnos encola solo con conexión conectada y una vez por turno', async () => {
    const turno = (
      await q<{ id: string }>(
        `insert into ${SCHEMA}.pacientes(tenant_id, documento_tipo, documento_numero)
         values ($1,'DNI','30999001') returning id`,
        [TENANT.id],
      )
    )[0];
    const turnoId = (
      await q<{ id: string }>(
        `insert into ${SCHEMA}.turnos(tenant_id, profesional_id, paciente_id, inicio, fin)
         values ($1,$2,$3, now() + interval '1 day', now() + interval '1 day' + interval '30 minutes')
         returning id`,
        [TENANT.id, PROF, turno.id],
      )
    )[0].id;

    // Sin conexión no hay backlog (§9.1).
    let pendientes = await q<{ n: number }>(
      `select count(*)::int as n from ${SCHEMA}.sincronizaciones_calendario where turno_id = $1`,
      [turnoId],
    );
    expect(pendientes[0].n).toBe(0);

    const conexionId = (
      await q<{ id: string }>(
        `insert into ${SCHEMA}.conexiones_calendario(
           tenant_id, user_id, profesional_id, estado, google_calendar_id, conectada_en
         ) values ($1,$2,$3,'conectada','cal-1', now()) returning id`,
        [TENANT.id, USUARIOS_DEV.profesional, PROF],
      )
    )[0].id;

    // Un cambio del turno con conexión conectada encola.
    await q(`update ${SCHEMA}.turnos set inicio = inicio + interval '10 minutes' where id = $1`, [
      turnoId,
    ]);
    pendientes = await q(
      `select count(*)::int as n from ${SCHEMA}.sincronizaciones_calendario where turno_id = $1`,
      [turnoId],
    );
    expect(pendientes[0].n).toBe(1);

    // Cambios sucesivos refrescan la misma pendiente (una sola por turno).
    const v1 = (
      await q<{ turno_actualizado_en: string }>(
        `select turno_actualizado_en from ${SCHEMA}.sincronizaciones_calendario where turno_id = $1`,
        [turnoId],
      )
    )[0].turno_actualizado_en;
    await q(`update ${SCHEMA}.turnos set estado = 'confirmado' where id = $1`, [turnoId]);
    const fila = (
      await q<{ n: number; turno_actualizado_en: string }>(
        `select count(*)::int as n, min(turno_actualizado_en::text) as turno_actualizado_en
           from ${SCHEMA}.sincronizaciones_calendario where turno_id = $1`,
        [turnoId],
      )
    )[0];
    expect(fila.n).toBe(1);
    expect(String(fila.turno_actualizado_en)).not.toBe(String(v1));

    // Un UPDATE que no cambia lo reflejado en Calendar no reencola (guarda):
    // escribir google_event_id como hace el worker no produce otra fila.
    await q(`update ${SCHEMA}.turnos set google_event_id = 'evt-opaco' where id = $1`, [turnoId]);
    pendientes = await q(
      `select count(*)::int as n from ${SCHEMA}.sincronizaciones_calendario where turno_id = $1`,
      [turnoId],
    );
    expect(pendientes[0].n).toBe(1);

    // La segunda conexión vigente del mismo profesional choca con el único parcial.
    await expect(
      q(
        `insert into ${SCHEMA}.conexiones_calendario(
           tenant_id, user_id, profesional_id, estado
         ) values ($1,$2,$3,'requiere_reconexion')`,
        [TENANT.id, USUARIOS_DEV.profesional, PROF],
      ),
    ).rejects.toThrow();

    // desconectar_conexion_calendario cancela pendientes y limpia la cuenta.
    const desconectada = (
      await q<{ desconectar_conexion_calendario: boolean }>(
        `select ${SCHEMA}.desconectar_conexion_calendario($1)`,
        [conexionId],
      )
    )[0].desconectar_conexion_calendario;
    expect(desconectada).toBe(true);
    const estadoPendiente = (
      await q<{ estado: string }>(
        `select estado from ${SCHEMA}.sincronizaciones_calendario where turno_id = $1`,
        [turnoId],
      )
    )[0].estado;
    expect(estadoPendiente).toBe('cancelada');
    const conexion = (
      await q<{ estado: string; email: string | null }>(
        `select estado, email_cuenta as email from ${SCHEMA}.conexiones_calendario where id = $1`,
        [conexionId],
      )
    )[0];
    expect(conexion.estado).toBe('desconectada');
  });
});
