import { Configuracion } from '../config/configuracion';
import { DbDriverAdministrador } from './db-driver';
import { NeonDriver } from './drivers/neon.driver';
import { PgliteDriver } from './drivers/pglite.driver';

export function crearDriverBase(
  config: Configuracion,
  databaseUrlUnpooled?: string,
): DbDriverAdministrador {
  if (config.dbDriver === 'pglite') return new PgliteDriver(config.pgliteDataDir);
  return new NeonDriver(config.databaseUrl, databaseUrlUnpooled, config.dbPoolMax);
}
