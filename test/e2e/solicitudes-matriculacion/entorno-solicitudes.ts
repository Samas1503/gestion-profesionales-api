import { INestApplication } from '@nestjs/common';
import { PgliteDriver } from '../../../src/database/drivers/pglite.driver';
import { nombreSchemaTenant } from '../../../src/database/provisionamiento/schema-nombre';
import { sincronizarPermisos } from '../../../src/modules/permisos/sincronizar-permisos';
import {
  TENANT_DEMO_B_ID,
  TENANT_DEMO_B_SLUG,
  TENANT_DEMO_ID,
  TENANT_DEMO_SLUG,
  USUARIOS_DEV,
  type ClaveUsuarioDev,
} from '../../../src/modules/auth/drivers/usuarios-dev';
import { crearAppDePrueba, insertarDatosAuthDePrueba } from '../../helpers';

export const SCHEMA_A = nombreSchemaTenant(TENANT_DEMO_ID, TENANT_DEMO_SLUG);
export const SCHEMA_B = nombreSchemaTenant(TENANT_DEMO_B_ID, TENANT_DEMO_B_SLUG);

export async function crearAppSolicitudes(env?: Record<string, string>): Promise<{
  app: INestApplication;
  driver: PgliteDriver;
  cerrar: () => Promise<void>;
}> {
  const { crearBaseDePrueba } = await import('../../helpers');
  const base = await crearBaseDePrueba();
  await sincronizarPermisos(base.driver);
  await insertarDatosAuthDePrueba(base.driver);
  return crearAppDePrueba({
    driver: base.driver,
    env: {
      THROTTLE_FORMULARIO_POR_MINUTO: '1000',
      THROTTLE_FORMULARIO_POR_DIA: '1000',
      ...env,
    },
  });
}

export function usuario(clave: ClaveUsuarioDev): string {
  return USUARIOS_DEV[clave];
}
