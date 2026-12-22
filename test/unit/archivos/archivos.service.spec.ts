import { ConfigService } from '@nestjs/config';
import { contextoRequest, Sesion } from '../../../src/common/contexto/contexto-request';
import { TransactionRunner } from '../../../src/database/transaction-runner';
import { AuditoriaService } from '../../../src/modules/auditoria/auditoria.service';
import { ArchivosRepository } from '../../../src/modules/archivos/repositories/archivos.repository';
import { AlmacenamientoArchivosService } from '../../../src/modules/archivos/services/almacenamiento-archivos.service';
import { ArchivosService } from '../../../src/modules/archivos/services/archivos.service';

function sesionSecretaria(): Sesion {
  return {
    userId: '20000000-0000-4000-8000-000000000002',
    tenant: {
      id: '10000000-0000-4000-8000-000000000001',
      slug: 'tenant-ficticio',
      nombre: 'Tenant Ficticio',
    },
    roles: ['secretaria'],
    profesionalId: null,
    permisos: [{ codigo: 'archivo.crear', alcance: 'si' }],
  };
}

describe('ArchivosService', () => {
  it('si falla la metadata después de subir, el rollback elimina por la abstracción sin tapar el error original', async () => {
    const fallaBase = new Error('falla ficticia de base');
    const runner = {
      runEnTenant: jest.fn(async () => {
        throw fallaBase;
      }),
    } as unknown as TransactionRunner;
    const storage = {
      extensionPara: jest.fn(() => 'png'),
      rutaRelativa: jest.fn(() => 'tenant-ficticio/documentos/legajo/2026/12/archivo-ficticio.png'),
      guardar: jest.fn(async () => undefined),
      eliminar: jest.fn(async () => {
        throw new Error('falla ficticia de borrado');
      }),
    } as unknown as AlmacenamientoArchivosService;
    const config = {
      get: jest.fn(() => ({ uploadsMaxBytes: 1024 * 1024 })),
    } as unknown as ConfigService;
    const service = new ArchivosService(
      runner,
      {} as ArchivosRepository,
      storage,
      {} as AuditoriaService,
      config,
    );
    const archivo = {
      originalname: 'documento-ficticio.png',
      mimetype: 'image/png',
      size: 11,
      buffer: Buffer.from('png ficticio'),
    };

    await expect(
      contextoRequest.run({ requestId: 'req-ficticio', sesion: sesionSecretaria() }, () =>
        service.subir(archivo, { contexto: 'documentos/legajo' }),
      ),
    ).rejects.toBe(fallaBase);

    expect(storage.guardar).toHaveBeenCalledWith(
      archivo.buffer,
      'tenant-ficticio/documentos/legajo/2026/12/archivo-ficticio.png',
      'image/png',
    );
    expect(storage.eliminar).toHaveBeenCalledWith(
      'tenant-ficticio/documentos/legajo/2026/12/archivo-ficticio.png',
    );
    expect(storage).not.toHaveProperty('resolverAbsoluta');
  });
});
