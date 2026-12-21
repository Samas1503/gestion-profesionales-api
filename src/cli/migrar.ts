import { validarConfiguracionOperacion } from '../config/validar-configuracion';
import { cargarEnvCli } from './cargar-env';
import { crearDriverBase } from '../database/crear-driver';
import { aplicarMigracionesGlobales } from '../database/migraciones/runner';
import {
  migrarTenantsProvisionados,
  provisionarTenantsPendientes,
} from '../database/provisionamiento/provisionar-tenant';
import { sincronizarPermisos } from '../modules/permisos/sincronizar-permisos';
async function main() {
  cargarEnvCli();
  const c = validarConfiguracionOperacion(process.env);
  const d = crearDriverBase(c, c.databaseUrlUnpooled);
  await d.iniciar();
  try {
    const x = await aplicarMigracionesGlobales(d);
    console.log(
      x.length ? `Migraciones globales aplicadas: ${x.join(', ')}` : 'Migraciones globales al día',
    );
    await sincronizarPermisos(d);
    console.log('Matriz de permisos sincronizada');
    const p = await provisionarTenantsPendientes(d);
    console.log(
      `Tenants provisionados: ${p.procesados.length}` +
        (p.fallidos.length ? `; fallidos: ${p.fallidos.length}` : ''),
    );
    for (const f of p.fallidos) {
      console.error(`Falló provisión de tenant ${f.tenantId}: ${f.mensaje}`);
    }
    const m = await migrarTenantsProvisionados(d);
    const migracionesTenant = m.procesados.reduce((n, x) => n + x.migracionesAplicadas.length, 0);
    console.log(
      `Migraciones tenant verificadas en ${m.procesados.length} schemas provisionados; aplicadas: ${migracionesTenant}` +
        (m.fallidos.length ? `; fallidos: ${m.fallidos.length}` : ''),
    );
    for (const f of m.fallidos) {
      console.error(`Falló fan-out de tenant ${f.tenantId}: ${f.mensaje}`);
    }
    if (p.fallidos.length || m.fallidos.length) process.exitCode = 1;
  } finally {
    await d.cerrar();
  }
}
main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
