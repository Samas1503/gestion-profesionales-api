import { PgliteDriver } from '../../src/database/drivers/pglite.driver';
import { aplicarMigracionesGlobales } from '../../src/database/migraciones/runner';
import { provisionarTenant } from '../../src/database/provisionamiento/provisionar-tenant';
import { sincronizarPermisos } from '../../src/modules/permisos/sincronizar-permisos';

export async function crearBaseDePrueba(): Promise<{
  driver: PgliteDriver;
  cerrar: () => Promise<void>;
}> {
  const driver = new PgliteDriver('memory://');
  await driver.iniciar();
  // ADR 0020: solo migraciones globales (control plane public/app). Los schemas
  // tenant_<slug_seguro>_<uuid12> no se crean acá: los provisiona insertarTenantFicticio.
  await aplicarMigracionesGlobales(driver);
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
  // Control plane (ADR 0020): el registro del tenant vive en public.tenants.
  await driver.ejecutarComoAdministrador(
    `insert into public.tenants(id,slug,nombre,tipo,zona_horaria) values('${e.id}','${e.slug}',${sqlTexto(e.nombre)},'colegio','America/Argentina/Jujuy')`,
  );
  // Data plane: crea el schema tenant_<slug_seguro>_<uuid12>, aplica las migraciones tenant
  // pendientes y deja el tenant en estado_provisionamiento 'activo'.
  const { schemaNombre } = await provisionarTenant(driver, e.id);
  // Configuración operativa del tenant en su propio schema: la fila se asegura
  // con los datos recibidos. El template tenant ya crea la fila vacía, así que
  // el upsert es lo que asegura los datos (idempotente).
  await driver.ejecutarComoAdministrador(
    `insert into ${schemaNombre}.configuracion(tenant_id,datos) values('${e.id}',${sqlTexto(configuracion)}::jsonb) on conflict (tenant_id) do update set datos = excluded.datos`,
  );
}

export async function insertarMembresia(
  driver: PgliteDriver,
  e: { tenantId: string; userId: string; rol: string },
): Promise<void> {
  // La membresía exige usuario activo y pertenencia validada al tenant (WI-U).
  // Las tres tablas son control plane (ADR 0020): quedan en public.*.
  await driver.ejecutarComoAdministrador(
    `insert into public.usuarios(id,auth_proveedor,nombre_visible,estado) values('${e.userId}','dev','Usuario Ejemplo','activo') on conflict (id) do nothing;
     insert into public.usuario_institucion(tenant_id,user_id,estado_validacion) values('${e.tenantId}','${e.userId}','validado') on conflict (tenant_id,user_id) do nothing;
     insert into public.membresias(tenant_id,user_id,rol) values('${e.tenantId}','${e.userId}','${e.rol}')`,
  );
}
