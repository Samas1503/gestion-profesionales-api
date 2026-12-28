// Tests unitarios de las reglas RN-3.25 a RN-3.29 de la declaración jurada.
import { contextoRequest, Sesion } from '../../../src/common/contexto/contexto-request';
import { CursorService } from '../../../src/common/pagination/cursor.service';
import { Trx } from '../../../src/database/db-driver';
import { TransactionRunner } from '../../../src/database/transaction-runner';
import { AuditoriaService } from '../../../src/modules/auditoria/auditoria.service';
import { DeclaracionesJuradasRepository } from '../../../src/modules/declaraciones-juradas/repositories/declaraciones-juradas.repository';
import { DeclaracionesJuradasService } from '../../../src/modules/declaraciones-juradas/services/declaraciones-juradas.service';
import { PermisosService } from '../../../src/modules/permisos/permisos.service';

const TENANT_ID = '10000000-0000-4000-8000-000000000001';
const PROFESIONAL_ID = '30000000-0000-4000-8000-000000000001';
const USUARIO_ID = '20000000-0000-4000-8000-000000000005';

function sesionProfesional(): Sesion {
  return {
    userId: USUARIO_ID,
    tenant: { id: TENANT_ID, slug: 'colegio-demo', nombre: 'Colegio Demo' },
    roles: ['profesional'],
    profesionalId: PROFESIONAL_ID,
    permisos: [{ codigo: 'declaracion_jurada.presentar', alcance: 'propio' }],
  };
}

function sesionSinLegajo(): Sesion {
  return { ...sesionProfesional(), profesionalId: null };
}

function textoVigente(version = 1) {
  return {
    id: 'texto-id',
    version,
    texto: 'Texto ficticio configurable de la declaración jurada de prueba',
    vigente: true,
    creadoEn: new Date().toISOString(),
  };
}

function crearServicio(repoParcial: Record<string, unknown> = {}) {
  const trx = {} as Trx;
  const repo = {
    textoVigente: jest.fn().mockResolvedValue(textoVigente()),
    maximaVersionTexto: jest.fn().mockResolvedValue(1),
    insertarTextoVigente: jest
      .fn()
      .mockImplementation(async (_t, _id, e: { version: number }) => textoVigente(e.version)),
    presentar: jest.fn().mockImplementation(async (_t, _id, e: Record<string, unknown>) => ({
      id: 'ddjj-id',
      profesionalId: e.profesionalId,
      textoId: 'texto-id',
      textoVersion: e.textoVersion,
      textoSnapshot: e.textoSnapshot,
      modalidad: e.modalidad,
      detalle: e.detalle,
      metodo: e.metodo,
      evidencia: e.evidencia,
      usuarioId: e.usuarioId,
      aceptadaEn: new Date().toISOString(),
      estado: 'vigente',
    })),
    buscarPorId: jest.fn(),
    listar: jest.fn().mockResolvedValue([]),
    listarTextos: jest.fn().mockResolvedValue([]),
    ...repoParcial,
  };
  const auditoria = { registrar: jest.fn().mockResolvedValue('auditoria-id') };
  const permisos = { alcanceDe: jest.fn().mockReturnValue('si') };
  const runEnTenant = jest.fn((fn: (trxInterno: Trx) => Promise<unknown>) => fn(trx));
  const service = new DeclaracionesJuradasService(
    { runEnTenant } as unknown as TransactionRunner,
    repo as unknown as DeclaracionesJuradasRepository,
    { decodificar: jest.fn() } as unknown as CursorService,
    auditoria as unknown as AuditoriaService,
    permisos as unknown as PermisosService,
  );
  return { service, repo, auditoria, permisos };
}

function ejecutar<T>(sesion: Sesion, fn: () => Promise<T>): Promise<T> {
  return contextoRequest.run(
    { requestId: 'unit-ddjj', sesion, ip: '198.51.100.7', userAgent: 'agente-ficticio' },
    fn,
  );
}

describe('DeclaracionesJuradasService: presentación', () => {
  it('exige legajo vinculado', async () => {
    const { service } = crearServicio();
    await expect(
      ejecutar(sesionSinLegajo(), () =>
        service.presentar({ modalidad: 'domicilio', aceptacion: true }),
      ),
    ).rejects.toMatchObject({ codigo: 'PROFESIONAL_NO_VINCULADO' });
  });

  it('la modalidad con consultorio exige detalle interno', async () => {
    const { service } = crearServicio();
    for (const modalidad of ['consultorio', 'ambos'] as const) {
      await expect(
        ejecutar(sesionProfesional(), () => service.presentar({ modalidad, aceptacion: true })),
      ).rejects.toMatchObject({ codigo: 'REGLA_DE_NEGOCIO' });
    }
    // Domicilio puro no lo exige.
    const creada = await ejecutar(sesionProfesional(), () =>
      service.presentar({ modalidad: 'domicilio', aceptacion: true }),
    );
    expect(creada.modalidad).toBe('domicilio');
  });

  it('snapshottea el texto vigente y registra la evidencia de la sesión', async () => {
    const { service, repo, auditoria } = crearServicio();
    const creada = await ejecutar(sesionProfesional(), () =>
      service.presentar({
        modalidad: 'ambos',
        detalle: 'Consultorio ficticio de prueba unitaria',
        aceptacion: true,
      }),
    );
    const args = repo.presentar.mock.calls.at(-1)?.[2] as Record<string, unknown>;
    expect(args.textoSnapshot).toBe(textoVigente().texto);
    expect(args.textoVersion).toBe(1);
    expect(args.metodo).toBe('aceptacion_digital');
    expect(args.evidencia).toEqual({ ip: '198.51.100.7', userAgent: 'agente-ficticio' });
    expect(args.usuarioId).toBe(USUARIO_ID);
    expect(creada.estado).toBe('vigente');
    expect(auditoria.registrar).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ accion: 'declaracion_jurada.presentar' }),
    );
  });

  it('sin texto vigente responde CONFIGURACION_INCOMPLETA', async () => {
    const { service } = crearServicio({ textoVigente: jest.fn().mockResolvedValue(null) });
    await expect(
      ejecutar(sesionProfesional(), () =>
        service.presentar({ modalidad: 'domicilio', aceptacion: true }),
      ),
    ).rejects.toMatchObject({ codigo: 'CONFIGURACION_INCOMPLETA' });
  });
});

describe('DeclaracionesJuradasService: textos configurables', () => {
  it('crea la versión siguiente y audita la conmutación de vigencia', async () => {
    const { service, repo, auditoria } = crearServicio();
    const sesion = {
      ...sesionProfesional(),
      roles: ['presidencia'] as never,
      profesionalId: null,
    };
    const creada = await ejecutar(sesion, () =>
      service.crearVersionTexto({
        texto: 'Texto nuevo ficticio de prueba para la versión siguiente.',
      }),
    );
    expect(creada.version).toBe(2);
    expect(repo.insertarTextoVigente).toHaveBeenCalled();
    expect(auditoria.registrar).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        accion: 'declaracion_jurada_texto.crear',
        despues: { version: 2, vigente: true },
      }),
    );
  });

  it('la gestión de textos exige alcance institucional', async () => {
    const { service, permisos } = crearServicio();
    permisos.alcanceDe.mockReturnValue('propio');
    await expect(
      ejecutar(sesionProfesional(), () => service.listarTextos({ limite: 10 })),
    ).rejects.toMatchObject({ codigo: 'SIN_PERMISO' });
  });
});
