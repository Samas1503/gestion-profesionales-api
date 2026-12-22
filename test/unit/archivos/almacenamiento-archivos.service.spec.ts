import { AlmacenamientoArchivosService } from '../../../src/modules/archivos/services/almacenamiento-archivos.service';
import { DriverAlmacenamientoArchivos } from '../../../src/modules/archivos/services/almacenamiento/driver-almacenamiento-archivos';

function driverFalso() {
  return {
    guardar: jest.fn(async () => undefined),
    abrir: jest.fn(async () => {
      throw new Error('no usado en este test');
    }),
    eliminar: jest.fn(async () => undefined),
  };
}

describe('AlmacenamientoArchivosService', () => {
  it('genera la clave tenant/contexto/yyyy/mm/archivo.ext compartida por los drivers', () => {
    const service = new AlmacenamientoArchivosService(
      driverFalso() as unknown as DriverAlmacenamientoArchivos,
    );
    const ruta = service.rutaRelativa({
      tenantSlug: 'Tenant Con Espacios',
      contexto: 'contenidos/curso',
      archivoId: '10000000-0000-4000-8000-000000000001',
      extension: 'png',
      fecha: new Date('2026-12-22T12:00:00Z'),
    });
    expect(ruta).toBe(
      'tenant-con-espacios/contenidos/curso/2026/12/10000000-0000-4000-8000-000000000001.png',
    );
  });

  it('pasa el MIME al driver en la subida', async () => {
    const driver = driverFalso();
    const service = new AlmacenamientoArchivosService(
      driver as unknown as DriverAlmacenamientoArchivos,
    );
    const contenido = Buffer.from('ficticio');
    await service.guardar(contenido, 'tenant/contexto/2026/12/archivo.png', 'image/png');
    expect(driver.guardar).toHaveBeenCalledWith(
      contenido,
      'tenant/contexto/2026/12/archivo.png',
      'image/png',
    );
  });

  it('expone eliminar para que el rollback no dependa del filesystem', async () => {
    const driver = driverFalso();
    const service = new AlmacenamientoArchivosService(
      driver as unknown as DriverAlmacenamientoArchivos,
    );
    await service.eliminar('tenant/contexto/2026/12/archivo.png');
    expect(driver.eliminar).toHaveBeenCalledWith('tenant/contexto/2026/12/archivo.png');
  });
});
