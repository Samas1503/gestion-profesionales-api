// Regresión ADR 0021: una base que ya tenía schemas tenant_<uuidhex> debe
// migrar a tenant_<slug_seguro>_<uuid12> sin perder datos ni dejar funciones públicas
// apuntando al schema viejo. El camino se simula aplicando primero la línea
// global/tenant anterior y después la migración de renombre + fan-out real.
import { copyFile, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PgliteDriver } from '../../src/database/drivers/pglite.driver';
import {
  aplicarMigracionesGlobales,
  aplicarMigracionesTenant,
} from '../../src/database/migraciones/runner';
import { nombreSchemaTenant } from '../../src/database/provisionamiento/schema-nombre';

const GLOBALES_PRE_ADR0021 = [
  '20261210120000_control_plane_base.sql',
  '20261210120100_usuarios_roles.sql',
  '20261210120200_auditoria_ruteo.sql',
  '20261210120300_cuarentena_legacy.sql',
  '20261210120400_endurecer_estado_usuarios.sql',
];
const TENANT_PRE_ADR0021 = [
  '20261210121000_nucleo.sql',
  '20261210122000_legajos.sql',
  '20261210123000_portal.sql',
];

async function copiarMigraciones(origen: string, nombres: readonly string[]): Promise<string> {
  const destino = await mkdtemp(join(tmpdir(), 'migraciones-pre-adr0021-'));
  await Promise.all(nombres.map((nombre) => copyFile(join(origen, nombre), join(destino, nombre))));
  return destino;
}

/** Aplica los templates históricos sobre un schema tenant_<uuidhex>. Es una
 * simulación de la línea vieja: el runner actual correctamente rechaza ese
 * formato, así que acá se reproduce su efecto sin usarlo como camino vigente.
 */
async function aplicarTemplatesLegacy(
  driver: PgliteDriver,
  tenantId: string,
  schemaLegacy: string,
): Promise<void> {
  if (!/^tenant_[0-9a-f]{32}$/.test(schemaLegacy)) throw new Error('schema legacy inválido');
  for (const nombre of TENANT_PRE_ADR0021) {
    const plantilla = await readFile(join('db/migrations/tenant', nombre), 'utf8');
    const sql = plantilla
      .replaceAll('{{schema}}', schemaLegacy)
      .replaceAll('{{tenant_id}}', tenantId);
    await driver.ejecutarComoAdministrador(`BEGIN;
SELECT set_config('app.current_tenant_id', '${tenantId}', true);
SELECT set_config('app.current_tenant_schema', '${schemaLegacy}', true);
SELECT set_config('search_path', '${schemaLegacy},app,public', true);
${sql}
INSERT INTO app.migraciones_tenant (tenant_id, schema_nombre, nombre)
VALUES ('${tenantId}', '${schemaLegacy}', '${nombre}');
COMMIT;`);
  }
}

describe('renombre de schemas tenant (ADR 0021)', () => {
  it('renombra un schema legacy, conserva datos y reescribe funciones tenant-local', async () => {
    const driver = new PgliteDriver('memory://');
    const dirGlobalPre = await copiarMigraciones('db/migrations/global', GLOBALES_PRE_ADR0021);
    const dirTenantPre = await copiarMigraciones('db/migrations/tenant', TENANT_PRE_ADR0021);
    await driver.iniciar();

    const tenantId = '10000000-0000-4000-8000-000000000060';
    const slug = 'colegio-renombrado';
    const schemaLegacy = `tenant_${tenantId.replaceAll('-', '')}`;
    const schemaNuevo = nombreSchemaTenant(tenantId, slug);

    try {
      // Estado pre-ADR 0021: control plane anterior + schema tenant_<uuidhex>
      // con los tres templates originales ya aplicados.
      await aplicarMigracionesGlobales(driver, dirGlobalPre);
      await driver.ejecutarComoAdministrador(
        `insert into public.tenants(id,slug,nombre,tipo,zona_horaria,schema_nombre,estado_provisionamiento)
         values('${tenantId}','${slug}','Colegio Renombrado','colegio','America/Argentina/Jujuy','${schemaLegacy}','activo')`,
      );
      await driver.ejecutarComoAdministrador(`create schema "${schemaLegacy}"`);
      await driver.ejecutarComoAdministrador(`grant usage on schema "${schemaLegacy}" to app_user`);
      await aplicarTemplatesLegacy(driver, tenantId, schemaLegacy);
      await driver.ejecutarComoAdministrador(
        `insert into ${schemaLegacy}.profesionales(tenant_id,nombre_completo,matricula,estado_habilitacion)
         values('${tenantId}','Ana Ejemplo','MP-0001','habilitado')`,
      );
      const antes = await driver.consultarComoAdministrador<{ nombre_completo: string }>(
        `select * from ${schemaLegacy}.padron_publico('${tenantId}'::uuid)`,
      );
      expect(antes).toHaveLength(1);

      // La pista global real detecta aplicadas las migraciones viejas y aplica
      // solo 20261210120500, que renombra schema y control plane.
      await aplicarMigracionesGlobales(driver);
      const tenant = await driver.consultarComoAdministrador<{ schema_nombre: string }>(
        'select schema_nombre from public.tenants where id = $1',
        [tenantId],
      );
      expect(tenant[0].schema_nombre).toBe(schemaNuevo);
      const namespaces = await driver.consultarComoAdministrador<{ nspname: string }>(
        'select nspname from pg_catalog.pg_namespace where nspname = any($1::text[])',
        [[schemaLegacy, schemaNuevo]],
      );
      expect(namespaces.map((n) => n.nspname)).toEqual([schemaNuevo]);

      // El fan-out real aplica la migración tenant de reescritura. Los tres
      // templates anteriores no se reaplican porque ya están registrados.
      const aplicadas = await aplicarMigracionesTenant(driver, {
        tenantId,
        schemaNombre: schemaNuevo,
      });
      expect(aplicadas).toEqual([
        '20261210124000_reescribir_funciones_schema_legible.sql',
        '20261210125000_archivos.sql',
        '20261211120000_portada_contenido.sql',
        '20261211130000_agenda.sql',
        '20261211133000_agenda_operacion_worker.sql',
        '20261213120000_calendario.sql',
        '20261214120000_reunion_13_12.sql',
        '20261214120100_panel.sql',
        '20261214120200_solicitudes_matriculacion.sql',
        '20261214120300_endurecimientos_reunion.sql',
        '20261214120400_orden_formacion_exacto.sql',
        '20261214120500_inmutabilidad_sugerencias.sql',
        '20261214120600_endurecer_vinculacion_google.sql',
        '20261214231000_profesionales_es_prueba.sql',
        '20261215120000_unificar_funciones_publicas.sql',
        '20261222120000_autoedicion_datos_personales.sql',
        '20261223171500_admin_lectura_credenciales.sql',
        '20261226120000_cursos_convocatorias.sql',
        '20261226121000_localidad_publica.sql',
        '20261226122000_declaracion_jurada_atencion.sql',
        '20261226182000_etapa4_plantillas_hc.sql',
        '20261226183000_etapa4_historia_nucleo.sql',
        '20261226184000_etapa4_afecciones.sql',
        '20261226185000_etapa4_seed_podologia.sql',
      ]);

      const despues = await driver.consultarComoAdministrador<{ nombre_completo: string }>(
        `select * from ${schemaNuevo}.padron_publico('${tenantId}'::uuid)`,
      );
      expect(despues).toHaveLength(1);
      expect(despues[0].nombre_completo).toBe('Ana Ejemplo');

      const definiciones = await driver.consultarComoAdministrador<{
        proname: string;
        definicion: string;
      }>(
        `select p.proname, pg_catalog.pg_get_functiondef(p.oid) as definicion
         from pg_catalog.pg_proc p
         join pg_catalog.pg_namespace n on n.oid = p.pronamespace
         where n.nspname = $1`,
        [schemaNuevo],
      );
      expect(definiciones.length).toBeGreaterThan(0);
      for (const funcion of definiciones) {
        expect(funcion.definicion).not.toContain(schemaLegacy);
      }
    } finally {
      await driver.cerrar();
      await rm(dirGlobalPre, { recursive: true, force: true });
      await rm(dirTenantPre, { recursive: true, force: true });
    }
  }, 120000);
});
