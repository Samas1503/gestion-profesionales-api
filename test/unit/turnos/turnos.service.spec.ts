import { contextoRequest, Sesion } from '../../../src/common/contexto/contexto-request';
import { ErrorDeDominio } from '../../../src/common/errors/error-de-dominio';
import { CursorService } from '../../../src/common/pagination/cursor.service';
import { Trx } from '../../../src/database/db-driver';
import { TransactionRunner } from '../../../src/database/transaction-runner';
import { AuditoriaService } from '../../../src/modules/auditoria/auditoria.service';
import { TurnoAgendaEntidad } from '../../../src/modules/turnos/entities/agenda.entity';
import { ErrorAgenda } from '../../../src/modules/turnos/errores/error-agenda';
import { TurnosRepository } from '../../../src/modules/turnos/repositories/turnos.repository';
import { TurnosService } from '../../../src/modules/turnos/services/turnos.service';

const TENANT_ID = '10000000-0000-4000-8000-000000000001';
const PROFESIONAL_ID = '30000000-0000-4000-8000-000000000001';
const TURNO_ID = '40000000-0000-4000-8000-000000000001';
const PACIENTE_ID = '50000000-0000-4000-8000-000000000001';

function sesionProfesional(): Sesion {
  return {
    userId: '20000000-0000-4000-8000-000000000005',
    tenant: { id: TENANT_ID, slug: 'colegio-demo', nombre: 'Colegio Demo' },
    roles: ['profesional'],
    profesionalId: PROFESIONAL_ID,
    permisos: [{ codigo: 'turno.crear', alcance: 'propio' }],
  };
}

function ejecutar<T>(sesion: Sesion, fn: () => Promise<T>): Promise<T> {
  return contextoRequest.run({ requestId: 'unit-turnos-manual', sesion }, fn);
}

function intervalo(inicioEnMs: number, duracionMinutos = 30): { inicio: string; fin: string } {
  return {
    inicio: new Date(inicioEnMs).toISOString(),
    fin: new Date(inicioEnMs + duracionMinutos * 60 * 1000).toISOString(),
  };
}

function crearServicio() {
  const trx = {} as Trx;
  let estado: 'nuevo' | 'confirmado' = 'nuevo';
  const turno = (): TurnoAgendaEntidad => ({
    id: TURNO_ID,
    inicio: '2099-01-05T12:00:00.000Z',
    fin: '2099-01-05T12:30:00.000Z',
    estado,
    origen: 'admin',
    profesionalId: PROFESIONAL_ID,
    paciente: {
      id: PACIENTE_ID,
      nombreCompleto: 'Paciente Manual',
      documentoTipo: 'DNI',
      documentoNumero: '30222001',
    },
    telefonoContactoCargado: true,
    fueraDeHorario: false,
  });
  const repo = {
    contextoTemporal: jest.fn().mockImplementation(async () => ({
      zona: 'America/Argentina/Jujuy',
      hoy: new Date().toISOString().slice(0, 10),
      ahora: new Date().toISOString(),
      fechaInstante: null,
    })),
    existeOcupacion: jest.fn().mockResolvedValue(false),
    pacienteConTurnosProfesional: jest.fn().mockResolvedValue(false),
    reservarTurno: jest.fn().mockResolvedValue(TURNO_ID),
    confirmarTurno: jest.fn().mockImplementation(async () => {
      estado = 'confirmado';
      return true;
    }),
    turnoPorId: jest.fn().mockImplementation(async () => turno()),
    disponibilidad: jest.fn(),
    turnosActivosDeDocumento: jest.fn(),
    topeTurnosPorDocumento: jest.fn(),
  };
  const auditoria = { registrar: jest.fn().mockResolvedValue('auditoria-id') };
  const runEnTenant = jest.fn((fn: (trxInterno: Trx) => Promise<unknown>) => fn(trx));
  const service = new TurnosService(
    { runEnTenant } as unknown as TransactionRunner,
    repo as unknown as TurnosRepository,
    auditoria as unknown as AuditoriaService,
    {} as CursorService,
  );
  return { service, repo, auditoria, runEnTenant, trx };
}

function entrada(inicio: string, fin: string, extra: Record<string, unknown> = {}) {
  return {
    documentoTipo: ' dni ',
    documentoNumero: '30.222 001',
    nombreCompleto: '  Paciente Manual  ',
    telefono: '+54 9-388 400 0000',
    inicio,
    fin,
    ...extra,
  };
}

describe('TurnosService.crearManual', () => {
  it('normaliza documento y teléfono, usa el profesional de sesión y no exige hueco público', async () => {
    const { service, repo } = crearServicio();
    const { inicio, fin } = intervalo(Date.now() + 2 * 24 * 60 * 60 * 1000, 45);

    const creado = await ejecutar(sesionProfesional(), () =>
      service.crearManual(entrada(inicio, fin)),
    );

    expect(creado.id).toBe(TURNO_ID);
    expect(repo.existeOcupacion).toHaveBeenCalledWith(
      expect.anything(),
      TENANT_ID,
      PROFESIONAL_ID,
      inicio,
      fin,
    );
    expect(repo.reservarTurno).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        profesionalId: PROFESIONAL_ID,
        documentoTipo: 'DNI',
        documentoNumero: '30222001',
        nombreCompleto: 'Paciente Manual',
        telefono: '+5493884000000',
        inicio,
        fin,
        origen: 'admin',
      }),
    );
    // El alta manual no es reserva pública: no consulta huecos exactos ni tope.
    expect(repo.disponibilidad).not.toHaveBeenCalled();
    expect(repo.topeTurnosPorDocumento).not.toHaveBeenCalled();
    expect(repo.turnosActivosDeDocumento).not.toHaveBeenCalled();
  });

  it('exige nombre solo cuando el documento todavía no es visible para el profesional', async () => {
    const { service, repo } = crearServicio();
    const { inicio, fin } = intervalo(Date.now() + 2 * 24 * 60 * 60 * 1000);

    await expect(
      ejecutar(sesionProfesional(), () =>
        service.crearManual({
          documentoNumero: '30222001',
          inicio,
          fin,
        }),
      ),
    ).rejects.toMatchObject<Partial<ErrorDeDominio>>({ codigo: 'SOLICITUD_INVALIDA' });
    expect(repo.reservarTurno).not.toHaveBeenCalled();

    repo.pacienteConTurnosProfesional.mockResolvedValue(true);
    await ejecutar(sesionProfesional(), () =>
      service.crearManual({ documentoNumero: '30222001', inicio, fin }),
    );
    expect(repo.reservarTurno).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ nombreCompleto: null }),
    );
  });

  it('corta por solape antes de tocar paciente o insertar', async () => {
    const { service, repo } = crearServicio();
    repo.existeOcupacion.mockResolvedValue(true);
    const { inicio, fin } = intervalo(Date.now() + 2 * 24 * 60 * 60 * 1000);

    await expect(
      ejecutar(sesionProfesional(), () => service.crearManual(entrada(inicio, fin))),
    ).rejects.toMatchObject<Partial<ErrorAgenda>>({ codigo: 'TURNO_SUPERPUESTO' });
    expect(repo.pacienteConTurnosProfesional).not.toHaveBeenCalled();
    expect(repo.reservarTurno).not.toHaveBeenCalled();
  });

  it('rechaza un alta en pasado con FUERA_DE_HORARIO sin abrir escritura', async () => {
    const { service, repo } = crearServicio();
    const inicioMs = Date.now() - 2 * 60 * 60 * 1000;
    const { inicio, fin } = intervalo(inicioMs);

    await expect(
      ejecutar(sesionProfesional(), () => service.crearManual(entrada(inicio, fin))),
    ).rejects.toMatchObject<Partial<ErrorAgenda>>({ codigo: 'FUERA_DE_HORARIO' });
    expect(repo.reservarTurno).not.toHaveBeenCalled();
  });

  it('estadoInicial confirmado ejecuta la transición dentro de la transacción y audita ese estado', async () => {
    const { service, repo, auditoria } = crearServicio();
    const { inicio, fin } = intervalo(Date.now() + 2 * 24 * 60 * 60 * 1000);

    const creado = await ejecutar(sesionProfesional(), () =>
      service.crearManual(entrada(inicio, fin, { estadoInicial: 'confirmado' })),
    );

    expect(creado.estado).toBe('confirmado');
    expect(repo.confirmarTurno).toHaveBeenCalledWith(expect.anything(), TURNO_ID);
    expect(auditoria.registrar).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        accion: 'turno.crear',
        recursoTipo: 'turno',
        recursoId: TURNO_ID,
        detalle: expect.objectContaining({ estadoInicial: 'confirmado', origen: 'admin' }),
      }),
    );
  });
});
