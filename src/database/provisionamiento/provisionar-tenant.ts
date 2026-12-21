import { DbDriverAdministrador } from '../db-driver';
import { aplicarMigracionesTenant, CARPETA_MIGRACIONES_TENANT } from '../migraciones/runner';
import { nombreSchemaTenant, validarUuid } from './schema-nombre';

export type ResultadoProvisionamiento = {
  tenantId: string;
  schemaNombre: string;
  migracionesAplicadas: string[];
};

export type ResultadoProvisionamientoMasivo = {
  procesados: ResultadoProvisionamiento[];
  fallidos: { tenantId: string; mensaje: string }[];
};

type FilaTenant = {
  id: string;
  slug: string;
  schema_nombre: string | null;
  eliminado_en: string | null;
  estado_provisionamiento: string | null;
};

/**
 * Provisiona un schema tenant (ADR 0020) con el rol administrador/directo,
 * nunca con el rol runtime. Idempotente: re-ejecutar verifica el schema
 * determinístico, crea lo que falte y aplica solo migraciones pendientes.
 */
export async function provisionarTenant(
  driver: DbDriverAdministrador,
  tenantId: string,
  carpetaMigraciones = CARPETA_MIGRACIONES_TENANT,
): Promise<ResultadoProvisionamiento> {
  const id = validarUuid(tenantId);
  const filas = await driver.consultarComoAdministrador<FilaTenant>(
    'select id, slug, schema_nombre, eliminado_en, estado_provisionamiento from public.tenants where id = $1',
    [id],
  );
  const tenant = filas[0];
  if (!tenant) throw new Error('El tenant no existe');
  if (tenant.eliminado_en) throw new Error('El tenant está eliminado');

  // El schema es determinístico y legible: `tenant_<slug_seguro>_<uuid12>`
  // derivado del control plane, nunca enviado por el cliente (ADR 0021).
  const schemaNombre = nombreSchemaTenant(id, tenant.slug);
  if (tenant.schema_nombre && tenant.schema_nombre !== schemaNombre) {
    throw new Error('Drift: tenants.schema_nombre no coincide con el schema determinístico');
  }

  try {
    if (!tenant.schema_nombre) {
      await driver.consultarComoAdministrador(
        'update public.tenants set schema_nombre = $2 where id = $1 and schema_nombre is null',
        [id, schemaNombre],
      );
    }
    await driver.ejecutarComoAdministrador(`create schema if not exists "${schemaNombre}"`);
    await driver.ejecutarComoAdministrador(`grant usage on schema "${schemaNombre}" to app_user`);
    const migracionesAplicadas = await aplicarMigracionesTenant(
      driver,
      { tenantId: id, schemaNombre },
      carpetaMigraciones,
    );
    // La suspensión es una decisión de control plane y jamás la revierte una
    // migración. Si el tenant se suspende mientras corre esta provisión, el
    // WHERE también evita reactivarlo.
    await driver.consultarComoAdministrador(
      `update public.tenants
       set estado_provisionamiento = 'activo'
       where id = $1 and estado_provisionamiento <> 'suspendido'`,
      [id],
    );
    return { tenantId: id, schemaNombre, migracionesAplicadas };
  } catch (error) {
    // Marca de falla para reintento solo durante la provisión inicial. Si el
    // tenant ya estaba activo, una migración tenant fallida no lo saca de
    // servicio: el CLI igual sale con error y el archivo pendiente se reintenta
    // en la próxima corrida. Suspendido tampoco cambia de estado.
    await driver
      .consultarComoAdministrador(
        `update public.tenants
         set estado_provisionamiento = 'error_provisionamiento'
         where id = $1
           and estado_provisionamiento in ('provisionando', 'error_provisionamiento')`,
        [id],
      )
      .catch(() => {});
    throw error;
  }
}

/**
 * Fan-out de provisión inicial/reintento: procesa solo tenants en
 * provisionando o error_provisionamiento (más el drift activo/sin schema, que
 * sí conviene reparar). Un tenant suspendido no entra acá:
 * recibirá migraciones por migrarTenantsProvisionados, pero jamás se reactiva
 * automáticamente. Cada tenant se procesa de forma independiente.
 */
export async function provisionarTenantsPendientes(
  driver: DbDriverAdministrador,
  carpetaMigraciones = CARPETA_MIGRACIONES_TENANT,
): Promise<ResultadoProvisionamientoMasivo> {
  const pendientes = await driver.consultarComoAdministrador<{ id: string }>(
    `select id from public.tenants
     where eliminado_en is null
       and (
         estado_provisionamiento in ('provisionando', 'error_provisionamiento')
         or (estado_provisionamiento = 'activo' and schema_nombre is null)
       )
     order by id`,
  );
  return provisionarLista(
    driver,
    pendientes.map((x) => x.id),
    carpetaMigraciones,
  );
}

/**
 * Fan-out de migraciones tenant sobre instituciones ya provisionadas. Es
 * necesario cuando se publica una migración tenant nueva: la provisión inicial
 * no basta. Incluye suspendidos para que no queden estructuralmente viejos,
 * pero provisionarTenant preserva ese estado. `provisionarTenant` es
 * idempotente y solo aplica archivos pendientes según app.migraciones_tenant.
 */
export async function migrarTenantsProvisionados(
  driver: DbDriverAdministrador,
  carpetaMigraciones = CARPETA_MIGRACIONES_TENANT,
): Promise<ResultadoProvisionamientoMasivo> {
  const provisionados = await driver.consultarComoAdministrador<{ id: string }>(
    `select id from public.tenants
     where eliminado_en is null
       and schema_nombre is not null
       and estado_provisionamiento in ('activo', 'suspendido')
     order by id`,
  );
  return provisionarLista(
    driver,
    provisionados.map((x) => x.id),
    carpetaMigraciones,
  );
}

async function provisionarLista(
  driver: DbDriverAdministrador,
  tenantIds: readonly string[],
  carpetaMigraciones: string,
): Promise<ResultadoProvisionamientoMasivo> {
  const resultado: ResultadoProvisionamientoMasivo = { procesados: [], fallidos: [] };
  for (const tenantId of tenantIds) {
    try {
      resultado.procesados.push(await provisionarTenant(driver, tenantId, carpetaMigraciones));
    } catch (error) {
      resultado.fallidos.push({
        tenantId,
        mensaje: error instanceof Error ? error.message : String(error),
      });
    }
  }
  return resultado;
}
