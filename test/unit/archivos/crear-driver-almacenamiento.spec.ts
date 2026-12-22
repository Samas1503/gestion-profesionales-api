import { Configuracion } from '../../../src/config/configuracion';
import { AlmacenamientoLocalDriver } from '../../../src/modules/archivos/services/almacenamiento/almacenamiento-local.driver';
import { AlmacenamientoR2Driver } from '../../../src/modules/archivos/services/almacenamiento/almacenamiento-r2.driver';
import { crearDriverAlmacenamiento } from '../../../src/modules/archivos/services/almacenamiento/crear-driver-almacenamiento';

function configuracion(cambios: Partial<Configuracion>): Configuracion {
  return {
    uploadsDir: 'uploads-test',
    storageDriver: 'local',
    ...cambios,
  } as Configuracion;
}

function r2Completa(cambios: Partial<Configuracion> = {}): Configuracion {
  return configuracion({
    storageDriver: 'r2',
    r2AccountId: 'cuenta-ficticia',
    r2AccessKeyId: 'clave-ficticia',
    r2SecretAccessKey: 'secreto-ficticio',
    r2Bucket: 'bucket-ficticio',
    ...cambios,
  });
}

describe('crearDriverAlmacenamiento', () => {
  it('crea driver local con STORAGE_DRIVER=local', () => {
    expect(crearDriverAlmacenamiento(configuracion({}))).toBeInstanceOf(AlmacenamientoLocalDriver);
  });

  it('crea driver R2 con configuración completa', () => {
    expect(crearDriverAlmacenamiento(r2Completa())).toBeInstanceOf(AlmacenamientoR2Driver);
  });

  it('con configuración R2 incompleta nombra las variables faltantes sin exponer valores', () => {
    let mensaje = '';
    try {
      crearDriverAlmacenamiento(
        r2Completa({
          r2AccountId: undefined,
          r2Endpoint: undefined,
          r2AccessKeyId: undefined,
          r2SecretAccessKey: undefined,
          r2Bucket: undefined,
        }),
      );
    } catch (error) {
      mensaje = (error as Error).message;
    }
    expect(mensaje).toContain('R2_ACCOUNT_ID o R2_ENDPOINT');
    expect(mensaje).toContain('R2_ACCESS_KEY_ID');
    expect(mensaje).toContain('R2_SECRET_ACCESS_KEY');
    expect(mensaje).toContain('R2_BUCKET');
    expect(mensaje).not.toContain('cuenta-ficticia');
    expect(mensaje).not.toContain('bucket-ficticio');
  });

  it('un driver desconocido falla claramente aunque se construya por fuera de la validación', () => {
    expect(() =>
      crearDriverAlmacenamiento(configuracion({ storageDriver: 'otro' as never })),
    ).toThrow(/STORAGE_DRIVER inválido/);
  });
});
