import { DevAuthDriver } from '../../src/modules/auth/drivers/dev-auth.driver';
import { ClaveUsuarioDev, USUARIOS_DEV } from '../../src/modules/auth/drivers/usuarios-dev';
import { SECRETO_TEST } from './app-de-prueba';

export function tokenDev(clave: ClaveUsuarioDev, secreto = SECRETO_TEST): string {
  return new DevAuthDriver(secreto, 'test').firmar(USUARIOS_DEV[clave]);
}
