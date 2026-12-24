import { ConfigService } from '@nestjs/config';
import { randomBytes } from 'node:crypto';
import { contextoRequest, Sesion } from '../../../src/common/contexto/contexto-request';
import { ErrorDeDominio } from '../../../src/common/errors/error-de-dominio';
import { CursorService } from '../../../src/common/pagination/cursor.service';
import { Trx } from '../../../src/database/db-driver';
import { TransactionRunner } from '../../../src/database/transaction-runner';
import { AuditoriaService } from '../../../src/modules/auditoria/auditoria.service';
import { CredencialListadoEntity } from '../../../src/modules/credenciales/entities/credencial.entity';
import { CredencialesRepository } from '../../../src/modules/credenciales/repositories/credenciales.repository';
import { CredencialesService } from '../../../src/modules/credenciales/services/credenciales.service';
import { PermisosService } from '../../../src/modules/permisos/permisos.service';

const TENANT_ID = '10000000-0000-4000-8000-000000000001';
const PROFESIONAL_ID = '31000000-0000-4000-8000-000000000001';
const SECRETO_CURSOR = randomBytes(32).toString('base64url');

function sesionConPermiso(alcance: 'si' | 'propio'): Sesion {
  return {
    userId: '20000000-0000-4000-8000-000000000001',
    tenant: { id: TENANT_ID, slug: 'colegio-demo', nombre: 'Colegio Demo' },
    roles: alcance === 'si' ? ['secretaria'] : ['profesional'],
    profesionalId: null,
    permisos: [{ codigo: 'credencial.leer', alcance }],
  };
}

function filaListado(parcial: Partial<CredencialListadoEntity> = {}): CredencialListadoEntity {
  return {
    profesionalId: PROFESIONAL_ID,
    nombreCompleto: 'Ana Ejemplo',
    matricula: 'MP-0001',
    fotoUrl: null,
    estadoHabilitacion: 'habilitado',
    tokenVerificacion: 't'.repeat(43),
    emitidaEn: new Date('2026-01-02T03:04:05.000Z'),
    ...parcial,
  };
}

function crearServicio() {
  const trx = {} as Trx;
  const repo = {
    listarResumen: jest.fn().mockResolvedValue([filaListado()]),
    configuracionTenant: jest.fn().mockResolvedValue({
      credencial: { urlVerificacionBase: 'http://localhost:3000/verificar' },
    }),
  };
  const runEnTenant = jest.fn((fn: (trxInterno: Trx) => Promise<unknown>) => fn(trx));
  const config = {
    get: () => ({ nodeEnv: 'test', cursorSecret: SECRETO_CURSOR }),
  } as unknown as ConfigService;
  const cursor = new CursorService(config);
  const service = new CredencialesService(
    { runEnTenant } as unknown as TransactionRunner,
    repo as unknown as CredencialesRepository,
    {} as unknown as AuditoriaService,
    {} as unknown as PermisosService,
    config,
    cursor,
  );
  return { service, repo, runEnTenant, cursor, trx };
}

function ejecutar<T>(sesion: Sesion, fn: () => Promise<T>): Promise<T> {
  return contextoRequest.run({ requestId: 'unit-credenciales-listado', sesion }, fn);
}

describe('CredencialesService.listar', () => {
  it('devuelve las claves exactas del ítem y construye la URL sin exponer el token suelto', async () => {
    const { service, repo, trx } = crearServicio();
    const res = await ejecutar(sesionConPermiso('si'), () =>
      service.listar({ limite: 50, q: 'an', conCredencial: true }),
    );

    expect(repo.listarResumen).toHaveBeenCalledWith(trx, {
      tenantId: TENANT_ID,
      q: 'an',
      conCredencial: true,
      cursor: null,
      limite: 50,
    });
    expect(res.siguienteCursor).toBeNull();
    expect(res.datos).toHaveLength(1);
    expect(Object.keys(res.datos[0]).sort()).toEqual(
      [
        'profesionalId',
        'nombreCompleto',
        'matricula',
        'fotoUrl',
        'emitidaEn',
        'urlVerificacion',
        'estadoHabilitacion',
      ].sort(),
    );
    expect(res.datos[0]).toEqual({
      profesionalId: PROFESIONAL_ID,
      nombreCompleto: 'Ana Ejemplo',
      matricula: 'MP-0001',
      fotoUrl: null,
      emitidaEn: '2026-01-02T03:04:05.000Z',
      urlVerificacion: `http://localhost:3000/verificar/${'t'.repeat(43)}`,
      estadoHabilitacion: 'habilitado',
    });
    expect(res.datos[0]).not.toHaveProperty('dni');
    expect(res.datos[0]).not.toHaveProperty('tokenVerificacion');
    expect(res.datos[0]).not.toHaveProperty('token');
  });

  it('pagina con el cursor opaco usando nombreCompleto y profesionalId', async () => {
    const { service, repo, cursor } = crearServicio();
    const primera = filaListado();
    const segunda = filaListado({
      profesionalId: '31000000-0000-4000-8000-000000000002',
      nombreCompleto: 'Bruno Ficticio',
      matricula: 'MP-0002',
    });
    const sobrante = filaListado({
      profesionalId: '31000000-0000-4000-8000-000000000003',
      nombreCompleto: 'Carla Muestra',
      matricula: 'MP-0003',
    });
    repo.listarResumen.mockResolvedValue([primera, segunda, sobrante]);

    const res = await ejecutar(sesionConPermiso('si'), () => service.listar({ limite: 2 }));

    expect(res.datos.map((x) => x.nombreCompleto)).toEqual(['Ana Ejemplo', 'Bruno Ficticio']);
    expect(typeof res.siguienteCursor).toBe('string');
    expect(cursor.decodificar(res.siguienteCursor as string)).toEqual({
      k: 'Bruno Ficticio',
      id: segunda.profesionalId,
    });

    await ejecutar(sesionConPermiso('si'), () =>
      service.listar({ limite: 2, cursor: res.siguienteCursor as string }),
    );
    expect(repo.listarResumen).toHaveBeenLastCalledWith(
      expect.anything(),
      expect.objectContaining({
        cursor: { k: 'Bruno Ficticio', id: segunda.profesionalId },
      }),
    );
  });

  it('el alcance propio no habilita la colección y no abre transacción', async () => {
    const { service, runEnTenant } = crearServicio();
    await expect(
      ejecutar(sesionConPermiso('propio'), () => service.listar({ limite: 50 })),
    ).rejects.toMatchObject<Partial<ErrorDeDominio>>({ codigo: 'SIN_PERMISO' });
    expect(runEnTenant).not.toHaveBeenCalled();
  });

  it('un cursor vacío es 400 de dominio antes de abrir transacción', async () => {
    const { service, runEnTenant } = crearServicio();
    await expect(
      ejecutar(sesionConPermiso('si'), () => service.listar({ limite: 50, cursor: '' })),
    ).rejects.toMatchObject<Partial<ErrorDeDominio>>({ codigo: 'SOLICITUD_INVALIDA' });
    expect(runEnTenant).not.toHaveBeenCalled();
  });

  it('sin credenciales en la página no exige configuración y devuelve nulos de credencial', async () => {
    const { service, repo } = crearServicio();
    repo.listarResumen.mockResolvedValue([
      filaListado({ tokenVerificacion: null, emitidaEn: null }),
    ]);
    repo.configuracionTenant.mockResolvedValue({});

    const res = await ejecutar(sesionConPermiso('si'), () =>
      service.listar({ limite: 50, conCredencial: false }),
    );

    expect(repo.configuracionTenant).not.toHaveBeenCalled();
    expect(res.datos[0].emitidaEn).toBeNull();
    expect(res.datos[0].urlVerificacion).toBeNull();
  });

  it('con credencial vigente y base inválida conserva el 422 del mecanismo de detalle', async () => {
    const { service, repo } = crearServicio();
    repo.configuracionTenant.mockResolvedValue({});

    await expect(
      ejecutar(sesionConPermiso('si'), () => service.listar({ limite: 50 })),
    ).rejects.toMatchObject<Partial<ErrorDeDominio>>({ codigo: 'CONFIGURACION_INCOMPLETA' });
  });
});
