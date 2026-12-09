import { validarConfiguracion } from '../config/validar-configuracion';
import { PgliteDriver } from '../database/drivers/pglite.driver';
import { aplicarMigraciones } from '../database/migraciones/runner';
import { sincronizarPermisos } from '../modules/permisos/sincronizar-permisos';
async function main() {
  const c = validarConfiguracion(process.env);
  if (c.dbDriver !== 'pglite')
    throw new Error('db:migrate solo implementado para PGlite en fase 1');
  const d = new PgliteDriver(c.pgliteDataDir);
  await d.iniciar();
  try {
    const x = await aplicarMigraciones(d);
    console.log(x.length ? `Migraciones aplicadas: ${x.join(', ')}` : 'Migraciones al día');
    await sincronizarPermisos(d);
    console.log('Matriz de permisos sincronizada');
  } finally {
    await d.cerrar();
  }
}
main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
