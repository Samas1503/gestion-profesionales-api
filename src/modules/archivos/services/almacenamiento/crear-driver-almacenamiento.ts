import { Configuracion } from '../../../../config/configuracion';
import { AlmacenamientoLocalDriver } from './almacenamiento-local.driver';
import { AlmacenamientoR2Driver, resolverEndpointR2 } from './almacenamiento-r2.driver';
import { DriverAlmacenamientoArchivos } from './driver-almacenamiento-archivos';

function errorConfiguracion(mensaje: string): never {
  throw new Error(`Configuración inválida: ${mensaje}`);
}

export function crearDriverAlmacenamiento(config: Configuracion): DriverAlmacenamientoArchivos {
  if (config.storageDriver === 'local') return new AlmacenamientoLocalDriver(config.uploadsDir);
  if (config.storageDriver !== 'r2') errorConfiguracion('STORAGE_DRIVER inválido');

  const faltantes: string[] = [];
  if (!config.r2AccountId && !config.r2Endpoint) faltantes.push('R2_ACCOUNT_ID o R2_ENDPOINT');
  if (!config.r2AccessKeyId) faltantes.push('R2_ACCESS_KEY_ID');
  if (!config.r2SecretAccessKey) faltantes.push('R2_SECRET_ACCESS_KEY');
  if (!config.r2Bucket) faltantes.push('R2_BUCKET');
  if (faltantes.length) {
    errorConfiguracion(`con STORAGE_DRIVER=r2 faltan ${faltantes.join(', ')}`);
  }

  return new AlmacenamientoR2Driver({
    bucket: config.r2Bucket as string,
    endpoint: resolverEndpointR2(config),
    accessKeyId: config.r2AccessKeyId as string,
    secretAccessKey: config.r2SecretAccessKey as string,
  });
}
