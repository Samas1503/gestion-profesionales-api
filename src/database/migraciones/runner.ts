import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { DbDriverAdministrador } from '../db-driver';
import { validarNombreSchemaTenant, validarUuid } from '../provisionamiento/schema-nombre';

export const CARPETA_MIGRACIONES_GLOBALES = 'db/migrations/global';
export const CARPETA_MIGRACIONES_TENANT = 'db/migrations/tenant';

type DestinoTenant = { tenantId: string; schemaNombre: string };

/** Registro de migraciones por pista (ADR 0020): globales y fan-out por tenant. */
async function asegurarRegistroMigraciones(driver: DbDriverAdministrador): Promise<void> {
  await driver.ejecutarComoAdministrador('create schema if not exists app');
  await driver.ejecutarComoAdministrador(`create table if not exists app.migraciones_globales (
  nombre text primary key,
  aplicada_en timestamptz not null default now()
)`);
  await driver.ejecutarComoAdministrador(`create table if not exists app.migraciones_tenant (
  tenant_id uuid not null,
  schema_nombre text not null,
  nombre text not null,
  aplicada_en timestamptz not null default now(),
  primary key (tenant_id, nombre)
)`);
}

async function listarArchivosSql(carpeta: string): Promise<string[]> {
  try {
    return (await readdir(carpeta)).filter((x) => x.endsWith('.sql')).sort();
  } catch (error) {
    // Carpeta todavía no creada: no hay migraciones pendientes de esa pista.
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw error;
  }
}

export async function aplicarMigracionesGlobales(
  driver: DbDriverAdministrador,
  carpeta = CARPETA_MIGRACIONES_GLOBALES,
): Promise<string[]> {
  await asegurarRegistroMigraciones(driver);
  const aplicadas: string[] = [];
  for (const nombre of await listarArchivosSql(carpeta)) {
    const rows = await driver.consultarComoAdministrador<{ nombre: string }>(
      'select nombre from app.migraciones_globales where nombre=$1',
      [nombre],
    );
    if (rows.length) continue;
    const sql = await readFile(join(carpeta, nombre), 'utf8');
    await driver.ejecutarMigracion(nombre, sql);
    aplicadas.push(nombre);
  }
  return aplicadas;
}

/**
 * Fan-out por tenant: renderiza los templates `{{schema}}` y `{{tenant_id}}`
 * con valores ya validados (regex estricta) antes de ejecutar. Nunca interpola
 * input externo. Cada archivo es atómico dentro de `ejecutarMigracion`.
 */
export async function aplicarMigracionesTenant(
  driver: DbDriverAdministrador,
  destino: DestinoTenant,
  carpeta = CARPETA_MIGRACIONES_TENANT,
): Promise<string[]> {
  const tenantId = validarUuid(destino.tenantId);
  const schemaNombre = validarNombreSchemaTenant(destino.schemaNombre);
  await asegurarRegistroMigraciones(driver);
  const aplicadas: string[] = [];
  for (const nombre of await listarArchivosSql(carpeta)) {
    const rows = await driver.consultarComoAdministrador<{ nombre: string }>(
      'select nombre from app.migraciones_tenant where tenant_id=$1 and nombre=$2',
      [tenantId, nombre],
    );
    if (rows.length) continue;
    const plantilla = await readFile(join(carpeta, nombre), 'utf8');
    const sql = plantilla
      .replaceAll('{{schema}}', schemaNombre)
      .replaceAll('{{tenant_id}}', tenantId);
    await driver.ejecutarMigracion(nombre, sql, { tipo: 'tenant', tenantId, schemaNombre });
    aplicadas.push(nombre);
  }
  return aplicadas;
}

/** Compatibilidad con el runner viejo: usa la pista global de ADR 0020. */
export async function aplicarMigraciones(
  driver: DbDriverAdministrador,
  carpeta = CARPETA_MIGRACIONES_GLOBALES,
): Promise<string[]> {
  return aplicarMigracionesGlobales(driver, carpeta);
}
