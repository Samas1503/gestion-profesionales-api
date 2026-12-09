import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { DbDriver } from '../db-driver';

type DriverMigraciones = DbDriver & {
  consultarComoAdministrador?<T = Record<string, unknown>>(
    sql: string,
    params?: unknown[],
  ): Promise<T[]>;
  ejecutarMigracion?(nombre: string, sql: string): Promise<void>;
};

export async function aplicarMigraciones(
  driver: DriverMigraciones,
  carpeta = 'supabase/migrations',
): Promise<string[]> {
  if (!driver.consultarComoAdministrador || !driver.ejecutarMigracion) {
    throw new Error('El runner de migraciones requiere un driver con soporte de administración');
  }
  await driver.ejecutarComoAdministrador('create schema if not exists app');
  await driver.ejecutarComoAdministrador(`create table if not exists app.migraciones_aplicadas (
  nombre text primary key,
  aplicada_en timestamptz not null default now()
)`);
  const archivos = (await readdir(carpeta)).filter((x) => x.endsWith('.sql')).sort();
  const aplicadas: string[] = [];
  for (const nombre of archivos) {
    const rows = await driver.consultarComoAdministrador<{ nombre: string }>(
      'select nombre from app.migraciones_aplicadas where nombre=$1',
      [nombre],
    );
    if (rows.length) continue;
    const sql = await readFile(join(carpeta, nombre), 'utf8');
    await driver.ejecutarMigracion(nombre, sql);
    aplicadas.push(nombre);
  }
  return aplicadas;
}
