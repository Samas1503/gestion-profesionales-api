import { PgliteDriver } from '../../src/database/drivers/pglite.driver';
import { aplicarMigraciones } from '../../src/database/migraciones/runner';

export async function crearBaseDePrueba(): Promise<{
  driver: PgliteDriver;
  cerrar: () => Promise<void>;
}> {
  const driver = new PgliteDriver('memory://');
  await driver.iniciar();
  await aplicarMigraciones(driver);
  return { driver, cerrar: () => driver.cerrar() };
}

function sqlTexto(valor: string): string {
  return `'${valor.replaceAll("'", "''")}'`;
}

export async function insertarTenantFicticio(
  driver: PgliteDriver,
  e: { id: string; slug: string; nombre: string; configuracion?: Record<string, unknown> },
): Promise<void> {
  const configuracion = JSON.stringify(e.configuracion ?? {});
  await driver.ejecutarComoAdministrador(
    `insert into public.tenants(id,slug,nombre,tipo,zona_horaria,configuracion) values('${e.id}','${e.slug}',${sqlTexto(e.nombre)},'colegio','America/Argentina/Jujuy','${configuracion}'::jsonb)`,
  );
}

export async function insertarMembresia(
  driver: PgliteDriver,
  e: { tenantId: string; userId: string; rol: string },
): Promise<void> {
  await driver.ejecutarComoAdministrador(
    `insert into public.membresias(tenant_id,user_id,rol) values('${e.tenantId}','${e.userId}','${e.rol}')`,
  );
}
