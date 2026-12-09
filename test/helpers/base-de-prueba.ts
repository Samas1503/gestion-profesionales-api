import { PgliteDriver } from '../../src/database/drivers/pglite.driver';
import { aplicarMigraciones } from '../../src/database/migraciones/runner';
import { sincronizarPermisos } from '../../src/modules/permisos/sincronizar-permisos';

export async function crearBaseDePrueba(): Promise<{
  driver: PgliteDriver;
  cerrar: () => Promise<void>;
}> {
  const driver = new PgliteDriver('memory://');
  await driver.iniciar();
  await aplicarMigraciones(driver);
  await sincronizarPermisos(driver);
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
  // La membresía exige usuario activo y pertenencia validada al tenant (WI-U).
  await driver.ejecutarComoAdministrador(
    `insert into public.usuarios(id,auth_proveedor,nombre_visible,estado) values('${e.userId}','dev','Usuario Ejemplo','activo') on conflict (id) do nothing;
     insert into public.usuario_institucion(tenant_id,user_id,estado_validacion) values('${e.tenantId}','${e.userId}','validado') on conflict (tenant_id,user_id) do nothing;
     insert into public.membresias(tenant_id,user_id,rol) values('${e.tenantId}','${e.userId}','${e.rol}')`,
  );
}
