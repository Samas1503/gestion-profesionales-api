/**
 * Reglas de dominio de la atención desde turno (RN-4.22/4.24, HU-4.18/4.19):
 * inferencia del tipo por historia, orden de la comprobación de existencia,
 * estados atendibles y validación del contrato.
 */
import { contextoRequest, Sesion } from '../../../src/common/contexto/contexto-request';
import { ErrorDeDominio } from '../../../src/common/errors/error-de-dominio';
import { Trx } from '../../../src/database/db-driver';
import { TransactionRunner } from '../../../src/database/transaction-runner';
import { AuditoriaService } from '../../../src/modules/auditoria/auditoria.service';
import { ClinicaRepository } from '../../../src/modules/historia-clinica/repositories/clinica.repository';
import { AtencionService } from '../../../src/modules/historia-clinica/services/atencion.service';
import { HistoriasService } from '../../../src/modules/historia-clinica/services/historias.service';

const TENANT_ID = '10000000-0000-4000-8000-000000000001';
const PROFESIONAL_ID = '30000000-0000-4000-8000-000000000001';
const TURNO_ID = '40000000-0000-4000-8000-000000000001';
const PACIENTE_ID = '50000000-0000-4000-8000-000000000001';
const HISTORIA_ID = '60000000-0000-4000-8000-000000000001';
const VERSION_ID = '70000000-0000-4000-8000-000000000001';
const ENCUENTRO_ID = '80000000-0000-4000-8000-000000000001';

function sesionProfesional(): Sesion {
  return {
    userId: '20000000-0000-4000-8000-000000000005',
    tenant: { id: TENANT_ID, slug: 'colegio-demo', nombre: 'Colegio Demo' },
    roles: ['profesional'],
    profesionalId: PROFESIONAL_ID,
    permisos: [],
  };
}

function ejecutar<T>(fn: () => Promise<T>): Promise<T> {
  return contextoRequest.run({ requestId: 'unit-atencion', sesion: sesionProfesional() }, fn);
}

function crearServicio(overrides: Partial<Record<string, jest.Mock>> = {}) {
  const trx = {} as Trx;
  const repo = {
    turnoPorId: jest.fn().mockResolvedValue({
      id: TURNO_ID,
      pacienteId: PACIENTE_ID,
      profesionalId: PROFESIONAL_ID,
      estado: 'nuevo',
      tipoTurnoCodigo: null,
    }),
    encuentroPorTurno: jest.fn().mockResolvedValue(null),
    lockParDocumento: jest.fn().mockResolvedValue(undefined),
    historiaPorPacienteProfesional: jest.fn().mockResolvedValue({
      id: HISTORIA_ID,
      pacienteId: PACIENTE_ID,
      profesionalId: PROFESIONAL_ID,
      numeroHistoria: 7,
    }),
    crearHistoria: jest.fn(),
    lockHistoria: jest.fn().mockResolvedValue(undefined),
    contarEncuentrosDeHistoria: jest.fn().mockResolvedValue(0),
    especialidadesDeProfesional: jest.fn().mockResolvedValue(['podologia']),
    plantillasTodas: jest
      .fn()
      .mockResolvedValue([
        { id: 'p1', codigo: 'podologia-jujuy', nombre: 'x', especialidad: 'podologia' },
      ]),
    versionVigente: jest.fn().mockResolvedValue({ id: VERSION_ID }),
    versionPorId: jest.fn().mockResolvedValue({
      id: VERSION_ID,
      plantillaId: 'p1',
      numero: 1,
      estado: 'publicada',
      publicadaEn: '2026-01-01',
    }),
    historiaPorId: jest.fn().mockResolvedValue({ id: HISTORIA_ID, numeroHistoria: 7 }),
    crearEncuentro: jest.fn().mockImplementation(async (_t, datos) => ({
      id: ENCUENTRO_ID,
      historiaId: datos.historiaId,
      profesionalId: datos.profesionalId,
      turnoId: datos.turnoId,
      tipo: datos.tipo,
      motivo: datos.motivo,
      tiempoEvolucion: datos.tiempoEvolucion,
      plantillaVersionId: datos.plantillaVersionId,
      estado: 'borrador',
      cerradoEn: null,
      creadoEn: '2026-01-01',
    })),
    ...overrides,
  };
  const runner = {
    runEnTenant: jest.fn().mockImplementation((fn: (t: Trx) => unknown) => fn(trx)),
  } as unknown as TransactionRunner;
  const auditoria = { registrar: jest.fn().mockResolvedValue(undefined) };
  const historias = {
    profesionalDeSesion: jest.fn().mockReturnValue(PROFESIONAL_ID),
  } as unknown as HistoriasService;
  const service = new AtencionService(
    runner,
    repo as unknown as ClinicaRepository,
    auditoria as unknown as AuditoriaService,
    historias,
  );
  return { service, repo, auditoria };
}

describe('AtencionService — RN-4.22/RN-4.24', () => {
  it('primera atención: tipo evaluacion_inicial, historiaCreada false con historia existente', async () => {
    const { service, repo } = crearServicio();
    const resultado = await ejecutar(() =>
      service.iniciarAtencion(TURNO_ID, { motivo: 'Consulta de prueba' }, sesionProfesional()),
    );
    expect(resultado.encuentroCreado).toBe(true);
    expect(resultado.historiaCreada).toBe(false);
    expect(resultado.encuentro.tipo).toBe('evaluacion_inicial');
    expect(repo.crearEncuentro).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ motivo: 'Consulta de prueba', turnoId: TURNO_ID }),
    );
  });

  it('con encuentros previos el tipo es control (RN-4.24)', async () => {
    const { service } = crearServicio({
      contarEncuentrosDeHistoria: jest.fn().mockResolvedValue(2),
    });
    const resultado = await ejecutar(() =>
      service.iniciarAtencion(TURNO_ID, { motivo: 'Control de prueba' }, sesionProfesional()),
    );
    expect(resultado.encuentro.tipo).toBe('control');
  });

  it('turno en estado nuevo es atendible; cancelado sin encuentro es TURNO_NO_ATENDIBLE', async () => {
    const cancelado = crearServicio({
      turnoPorId: jest.fn().mockResolvedValue({
        id: TURNO_ID,
        pacienteId: PACIENTE_ID,
        profesionalId: PROFESIONAL_ID,
        estado: 'cancelado',
        tipoTurnoCodigo: null,
      }),
    });
    await expect(
      ejecutar(() =>
        cancelado.service.iniciarAtencion(TURNO_ID, { motivo: 'x' }, sesionProfesional()),
      ),
    ).rejects.toMatchObject({ codigo: 'TURNO_NO_ATENDIBLE' });
  });

  it('turno cancelado CON encuentro devuelve la atención existente sin exigir estado', async () => {
    const { service, repo } = crearServicio({
      turnoPorId: jest.fn().mockResolvedValue({
        id: TURNO_ID,
        pacienteId: PACIENTE_ID,
        profesionalId: PROFESIONAL_ID,
        estado: 'cancelado',
        tipoTurnoCodigo: null,
      }),
      encuentroPorTurno: jest.fn().mockResolvedValue({
        id: ENCUENTRO_ID,
        historiaId: HISTORIA_ID,
        tipo: 'evaluacion_inicial',
        estado: 'cerrado',
        plantillaVersionId: VERSION_ID,
      }),
    });
    const resultado = await ejecutar(() =>
      service.iniciarAtencion(TURNO_ID, { motivo: 'repetición' }, sesionProfesional()),
    );
    expect(resultado.encuentroCreado).toBe(false);
    expect(resultado.encuentroId).toBe(ENCUENTRO_ID);
    expect(repo.crearEncuentro).not.toHaveBeenCalled();
  });

  it('turno ajeno es 404 uniforme', async () => {
    const { service } = crearServicio({
      turnoPorId: jest.fn().mockResolvedValue({
        id: TURNO_ID,
        pacienteId: PACIENTE_ID,
        profesionalId: 'otro-profesional',
        estado: 'nuevo',
        tipoTurnoCodigo: null,
      }),
    });
    await expect(
      ejecutar(() => service.iniciarAtencion(TURNO_ID, { motivo: 'x' }, sesionProfesional())),
    ).rejects.toMatchObject({ codigo: 'NO_ENCONTRADO' });
  });

  it('motivo es obligatorio y nunca se inventa', async () => {
    const { service } = crearServicio();
    await expect(
      ejecutar(() => service.iniciarAtencion(TURNO_ID, { motivo: '' }, sesionProfesional())),
    ).rejects.toMatchObject({ codigo: 'SOLICITUD_INVALIDA' });
  });

  it('sin plantillaVersionId autoresuelve solo con exactamente una candidata', async () => {
    const ambigua = crearServicio({
      plantillasTodas: jest.fn().mockResolvedValue([
        { id: 'p1', codigo: 'a', nombre: 'x', especialidad: 'podologia' },
        { id: 'p2', codigo: 'b', nombre: 'y', especialidad: 'podologia' },
      ]),
    });
    await expect(
      ejecutar(() =>
        ambigua.service.iniciarAtencion(TURNO_ID, { motivo: 'x' }, sesionProfesional()),
      ),
    ).rejects.toMatchObject({ codigo: 'PLANTILLA_NO_VIGENTE' });
  });

  it('plantillaVersionId explícita acepta publicada del tenant aunque la especialidad no coincida', async () => {
    const { service } = crearServicio({
      especialidadesDeProfesional: jest.fn().mockResolvedValue(['kinesiologia']),
    });
    const resultado = await ejecutar(() =>
      service.iniciarAtencion(
        TURNO_ID,
        { motivo: 'x', plantillaVersionId: VERSION_ID },
        sesionProfesional(),
      ),
    );
    expect(resultado.encuentroCreado).toBe(true);
  });

  it('plantillaVersionId no publicada → PLANTILLA_NO_VIGENTE', async () => {
    const { service } = crearServicio({
      versionPorId: jest.fn().mockResolvedValue({
        id: VERSION_ID,
        plantillaId: 'p1',
        numero: 1,
        estado: 'retirada',
        publicadaEn: '2026-01-01',
      }),
    });
    await expect(
      ejecutar(() =>
        service.iniciarAtencion(
          TURNO_ID,
          { motivo: 'x', plantillaVersionId: VERSION_ID },
          sesionProfesional(),
        ),
      ),
    ).rejects.toMatchObject({ codigo: 'PLANTILLA_NO_VIGENTE' });
  });

  it('alta de historia concurrente relee la fila ganadora sin duplicar', async () => {
    const { service, repo } = crearServicio({
      historiaPorPacienteProfesional: jest.fn().mockResolvedValueOnce(null).mockResolvedValueOnce({
        id: HISTORIA_ID,
        pacienteId: PACIENTE_ID,
        profesionalId: PROFESIONAL_ID,
        numeroHistoria: 9,
      }),
      crearHistoria: jest.fn().mockResolvedValue(null),
    });
    const resultado = await ejecutar(() =>
      service.iniciarAtencion(TURNO_ID, { motivo: 'x' }, sesionProfesional()),
    );
    expect(resultado.encuentroCreado).toBe(true);
    expect(resultado.historiaCreada).toBe(false);
    expect(resultado.numeroHistoria).toBe(9);
    expect(repo.crearHistoria).toHaveBeenCalledTimes(1);
  });

  it('ErrorDeDominio conserva el código esperado', () => {
    expect(new ErrorDeDominio('TURNO_NO_ATENDIBLE').codigo).toBe('TURNO_NO_ATENDIBLE');
  });
});
