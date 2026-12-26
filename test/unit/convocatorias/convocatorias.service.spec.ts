// Tests unitarios de las reglas de negocio RN-3A del pack de convocatorias.
import { contextoRequest, Sesion } from '../../../src/common/contexto/contexto-request';
import { CursorService } from '../../../src/common/pagination/cursor.service';
import { Trx } from '../../../src/database/db-driver';
import { TransactionRunner } from '../../../src/database/transaction-runner';
import { AuditoriaService } from '../../../src/modules/auditoria/auditoria.service';
import {
  ConvocatoriaEntidad,
  InscripcionEntidad,
} from '../../../src/modules/convocatorias/entities/convocatorias.entity';
import { ConvocatoriasRepository } from '../../../src/modules/convocatorias/repositories/convocatorias.repository';
import { ConvocatoriasService } from '../../../src/modules/convocatorias/services/convocatorias.service';
import { PermisosService } from '../../../src/modules/permisos/permisos.service';

const TENANT_ID = '10000000-0000-4000-8000-000000000001';
const CONTENIDO_ID = '40000000-0000-4000-8000-000000000001';
const CONVOCATORIA_ID = '40000000-0000-4000-8000-000000000002';
const INSCRIPCION_ID = '40000000-0000-4000-8000-000000000003';
const PROFESIONAL_ID = '30000000-0000-4000-8000-000000000001';
const USUARIO_ID = '20000000-0000-4000-8000-000000000005';

function sesionSecretaria(): Sesion {
  return {
    userId: USUARIO_ID,
    tenant: { id: TENANT_ID, slug: 'colegio-demo', nombre: 'Colegio Demo' },
    roles: ['secretaria'],
    profesionalId: null,
    permisos: [{ codigo: 'inscripcion.crear', alcance: 'si' }],
  };
}

function sesionTesoreria(): Sesion {
  return {
    userId: USUARIO_ID,
    tenant: { id: TENANT_ID, slug: 'colegio-demo', nombre: 'Colegio Demo' },
    roles: ['tesoreria'],
    profesionalId: null,
    permisos: [{ codigo: 'inscripcion.cobrar', alcance: 'si' }],
  };
}

function ejecutar<T>(sesion: Sesion, fn: () => Promise<T>): Promise<T> {
  return contextoRequest.run({ requestId: 'unit-convocatorias', sesion }, fn);
}

function convocatoriaVigente(overrides: Partial<ConvocatoriaEntidad> = {}): ConvocatoriaEntidad {
  return {
    id: CONVOCATORIA_ID,
    contenidoId: CONTENIDO_ID,
    apertura: new Date(Date.now() - 60_000).toISOString(),
    cierre: new Date(Date.now() + 60_000).toISOString(),
    cupo: null,
    destinatarios: ['matriculados', 'no_matriculados', 'estudiantes'],
    costo: null,
    creadoEn: new Date().toISOString(),
    actualizadoEn: new Date().toISOString(),
    ...overrides,
  };
}

function inscripcionBase(overrides: Partial<InscripcionEntidad> = {}): InscripcionEntidad {
  return {
    id: INSCRIPCION_ID,
    convocatoriaId: CONVOCATORIA_ID,
    contenidoId: CONTENIDO_ID,
    cursoTitulo: 'Curso ficticio',
    tipoInscripto: 'no_matriculado',
    profesionalId: null,
    nombreCompleto: 'Persona Ficticia',
    email: 'persona.ficticia@example.invalid',
    telefono: null,
    estado: 'registrada',
    movimientoId: null,
    registradaPor: USUARIO_ID,
    registradaEn: new Date().toISOString(),
    canceladaEn: null,
    motivoCancelacion: null,
    costo: '10.00',
    comprobante: null,
    ...overrides,
  };
}

function crearServicio(repoParcial: Record<string, unknown> = {}) {
  const trx = {} as Trx;
  const repo = {
    buscarContenido: jest.fn().mockResolvedValue({
      id: CONTENIDO_ID,
      tipo: 'curso',
      titulo: 'Curso ficticio',
      publicado: true,
    }),
    buscarConvocatoria: jest.fn().mockResolvedValue(convocatoriaVigente()),
    bloquearConvocatoria: jest.fn().mockResolvedValue(undefined),
    contarInscripcionesActivas: jest.fn().mockResolvedValue(0),
    datosProfesional: jest.fn().mockResolvedValue({
      nombreCompleto: 'Profesional Ficticio',
      email: 'prof.ficticio@example.invalid',
      telefono: null,
    }),
    insertarInscripcion: jest.fn().mockImplementation(async () => inscripcionBase()),
    buscarInscripcion: jest.fn().mockResolvedValue(inscripcionBase()),
    actualizarEstadoInscripcion: jest.fn().mockResolvedValue(undefined),
    insertarMovimientoInscripcion: jest.fn().mockResolvedValue('movimiento-id'),
    marcarCobroInscripcion: jest.fn().mockResolvedValue(undefined),
    insertarComprobante: jest.fn().mockResolvedValue(undefined),
    profesionalExiste: jest.fn().mockResolvedValue(true),
    ...repoParcial,
  };
  const auditoria = { registrar: jest.fn().mockResolvedValue('auditoria-id') };
  const permisos = {
    alcanceDe: jest.fn().mockImplementation((_roles: string[], permiso: string) => {
      if (permiso === 'inscripcion.crear') return 'si';
      if (permiso === 'inscripcion.leer') return 'si';
      return 'si';
    }),
  };
  const runEnTenant = jest.fn((fn: (trxInterno: Trx) => Promise<unknown>) => fn(trx));
  const service = new ConvocatoriasService(
    { runEnTenant } as unknown as TransactionRunner,
    repo as unknown as ConvocatoriasRepository,
    { decodificar: jest.fn() } as unknown as CursorService,
    auditoria as unknown as AuditoriaService,
    permisos as unknown as PermisosService,
  );
  return { service, repo, auditoria, permisos };
}

const entradaExterna = {
  tipoInscripto: 'no_matriculado' as const,
  nombreCompleto: 'Persona Ficticia',
  email: 'persona.ficticia@example.invalid',
};

describe('ConvocatoriasService: inscripción manual', () => {
  it('crea la inscripción dentro de ventana, destinatarios y cupo', async () => {
    const { service, repo } = crearServicio();
    const creada = await ejecutar(sesionSecretaria(), () =>
      service.inscribirManual(CONTENIDO_ID, entradaExterna),
    );
    expect(creada.estado).toBe('registrada');
    expect(repo.bloquearConvocatoria).toHaveBeenCalled();
    expect(repo.insertarInscripcion).toHaveBeenCalled();
  });

  it('rechaza con CONVOCATORIA_CERRADA antes de la apertura y después del cierre', async () => {
    const futura = crearServicio({
      buscarConvocatoria: jest.fn().mockResolvedValue(
        convocatoriaVigente({
          apertura: new Date(Date.now() + 60_000).toISOString(),
          cierre: new Date(Date.now() + 120_000).toISOString(),
        }),
      ),
    });
    await expect(
      ejecutar(sesionSecretaria(), () =>
        futura.service.inscribirManual(CONTENIDO_ID, entradaExterna),
      ),
    ).rejects.toMatchObject({ codigo: 'CONVOCATORIA_CERRADA' });

    const vencida = crearServicio({
      buscarConvocatoria: jest.fn().mockResolvedValue(
        convocatoriaVigente({
          apertura: new Date(Date.now() - 120_000).toISOString(),
          cierre: new Date(Date.now() - 60_000).toISOString(),
        }),
      ),
    });
    await expect(
      ejecutar(sesionSecretaria(), () =>
        vencida.service.inscribirManual(CONTENIDO_ID, entradaExterna),
      ),
    ).rejects.toMatchObject({ codigo: 'CONVOCATORIA_CERRADA' });
  });

  it('rechaza con DESTINATARIO_NO_HABILITADO un tipo fuera del conjunto', async () => {
    const { service } = crearServicio({
      buscarConvocatoria: jest
        .fn()
        .mockResolvedValue(convocatoriaVigente({ destinatarios: ['matriculados'] })),
    });
    await expect(
      ejecutar(sesionSecretaria(), () => service.inscribirManual(CONTENIDO_ID, entradaExterna)),
    ).rejects.toMatchObject({ codigo: 'DESTINATARIO_NO_HABILITADO' });
  });

  it('rechaza con CONVOCATORIA_SIN_CUPO cuando las vigentes cubren el cupo', async () => {
    const { service } = crearServicio({
      buscarConvocatoria: jest.fn().mockResolvedValue(convocatoriaVigente({ cupo: 2 })),
      contarInscripcionesActivas: jest.fn().mockResolvedValue(2),
    });
    await expect(
      ejecutar(sesionSecretaria(), () => service.inscribirManual(CONTENIDO_ID, entradaExterna)),
    ).rejects.toMatchObject({ codigo: 'CONVOCATORIA_SIN_CUPO' });
  });

  it('sin cupo no hay límite aunque haya muchas vigentes', async () => {
    const { service } = crearServicio({
      contarInscripcionesActivas: jest.fn().mockResolvedValue(500),
    });
    const creada = await ejecutar(sesionSecretaria(), () =>
      service.inscribirManual(CONTENIDO_ID, entradaExterna),
    );
    expect(creada.estado).toBe('registrada');
  });

  it('rechaza con CONVOCATORIA_NO_ENCONTRADA si el curso no tiene convocatoria', async () => {
    const { service } = crearServicio({
      buscarConvocatoria: jest.fn().mockResolvedValue(null),
    });
    await expect(
      ejecutar(sesionSecretaria(), () => service.inscribirManual(CONTENIDO_ID, entradaExterna)),
    ).rejects.toMatchObject({ codigo: 'CONVOCATORIA_NO_ENCONTRADA' });
  });

  it('rechaza convocatorias sobre contenidos que no son curso', async () => {
    const { service } = crearServicio({
      buscarContenido: jest.fn().mockResolvedValue({
        id: CONTENIDO_ID,
        tipo: 'autoridad',
        titulo: 'Autoridad ficticia',
        publicado: true,
      }),
    });
    await expect(
      ejecutar(sesionSecretaria(), () => service.inscribirManual(CONTENIDO_ID, entradaExterna)),
    ).rejects.toMatchObject({ codigo: 'REFERENCIA_INVALIDA' });
  });

  it('exige al menos un dato de contacto para externos', async () => {
    const { service } = crearServicio();
    await expect(
      ejecutar(sesionSecretaria(), () =>
        service.inscribirManual(CONTENIDO_ID, {
          tipoInscripto: 'no_matriculado',
          nombreCompleto: 'Sin Contacto Ficticio',
        }),
      ),
    ).rejects.toMatchObject({ codigo: 'REGLA_DE_NEGOCIO' });
  });

  it('los matriculados derivan datos del legajo y rechazan contacto explícito', async () => {
    const { service, repo } = crearServicio();
    await expect(
      ejecutar(sesionSecretaria(), () =>
        service.inscribirManual(CONTENIDO_ID, {
          tipoInscripto: 'matriculado',
          profesionalId: PROFESIONAL_ID,
          email: 'no.corresponde@example.invalid',
        }),
      ),
    ).rejects.toMatchObject({ codigo: 'SOLICITUD_INVALIDA' });

    const creada = await ejecutar(sesionSecretaria(), () =>
      service.inscribirManual(CONTENIDO_ID, {
        tipoInscripto: 'matriculado',
        profesionalId: PROFESIONAL_ID,
      }),
    );
    expect(creada).toBeTruthy();
    expect(repo.datosProfesional).toHaveBeenCalled();
    const args = repo.insertarInscripcion.mock.calls.at(-1);
    expect(args?.[2]).toMatchObject({
      profesionalId: PROFESIONAL_ID,
      email: 'prof.ficticio@example.invalid',
    });
  });

  it('los externos no admiten profesionalId', async () => {
    const { service } = crearServicio();
    await expect(
      ejecutar(sesionSecretaria(), () =>
        service.inscribirManual(CONTENIDO_ID, { ...entradaExterna, profesionalId: PROFESIONAL_ID }),
      ),
    ).rejects.toMatchObject({ codigo: 'SOLICITUD_INVALIDA' });
  });

  it('rechaza al profesional con alcance propio en la ruta institucional', async () => {
    const { service, permisos } = crearServicio();
    permisos.alcanceDe.mockReturnValue('propio');
    await expect(
      ejecutar(sesionSecretaria(), () => service.inscribirManual(CONTENIDO_ID, entradaExterna)),
    ).rejects.toMatchObject({ codigo: 'SIN_PERMISO' });
  });
});

describe('ConvocatoriasService: cambios de estado', () => {
  it('la cancelada es final y no admite transiciones', async () => {
    const { service } = crearServicio({
      buscarInscripcion: jest.fn().mockResolvedValue(inscripcionBase({ estado: 'cancelada' })),
    });
    await expect(
      ejecutar(sesionSecretaria(), () =>
        service.actualizarInscripcion(INSCRIPCION_ID, { estado: 'confirmada' }),
      ),
    ).rejects.toMatchObject({ codigo: 'TRANSICION_INVALIDA' });
  });

  it('el motivo de cancelación solo aplica al estado cancelada', async () => {
    const { service } = crearServicio();
    await expect(
      ejecutar(sesionSecretaria(), () =>
        service.actualizarInscripcion(INSCRIPCION_ID, {
          estado: 'confirmada',
          motivoCancelacion: 'motivo ficticio',
        }),
      ),
    ).rejects.toMatchObject({ codigo: 'SOLICITUD_INVALIDA' });
  });

  it('cancelar registra auditoría con antes/después de estado', async () => {
    const { service, auditoria, repo } = crearServicio();
    await ejecutar(sesionSecretaria(), () =>
      service.actualizarInscripcion(INSCRIPCION_ID, {
        estado: 'cancelada',
        motivoCancelacion: 'motivo ficticio',
      }),
    );
    expect(repo.actualizarEstadoInscripcion).toHaveBeenCalled();
    expect(auditoria.registrar).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        accion: 'inscripcion.actualizar',
        antes: { estado: 'registrada' },
        despues: { estado: 'cancelada' },
      }),
    );
  });
});

describe('ConvocatoriasService: cobro con comprobante interno', () => {
  it('no cobra una inscripción cancelada ni una convocatoria gratuita', async () => {
    const cancelada = crearServicio({
      buscarInscripcion: jest.fn().mockResolvedValue(inscripcionBase({ estado: 'cancelada' })),
    });
    await expect(
      ejecutar(sesionTesoreria(), () =>
        cancelada.service.registrarCobro(INSCRIPCION_ID, { medioPago: 'Efectivo ficticio' }),
      ),
    ).rejects.toMatchObject({ codigo: 'ESTADO_INVALIDO' });

    const gratuita = crearServicio({
      buscarInscripcion: jest.fn().mockResolvedValue(inscripcionBase({ costo: null })),
    });
    await expect(
      ejecutar(sesionTesoreria(), () =>
        gratuita.service.registrarCobro(INSCRIPCION_ID, { medioPago: 'Efectivo ficticio' }),
      ),
    ).rejects.toMatchObject({ codigo: 'ESTADO_INVALIDO' });
  });

  it('rechaza el cobro duplicado con COBRO_YA_REGISTRADO', async () => {
    const { service } = crearServicio({
      buscarInscripcion: jest
        .fn()
        .mockResolvedValue(inscripcionBase({ movimientoId: 'movimiento-previo' })),
    });
    await expect(
      ejecutar(sesionTesoreria(), () =>
        service.registrarCobro(INSCRIPCION_ID, { medioPago: 'Efectivo ficticio' }),
      ),
    ).rejects.toMatchObject({ codigo: 'COBRO_YA_REGISTRADO' });
  });

  it('crea movimiento, marca la inscripción y emite el comprobante en una transacción', async () => {
    const comprobante = {
      id: 'comprobante-id',
      inscripcionId: INSCRIPCION_ID,
      movimientoId: 'movimiento-id',
      numero: '1',
      emitidoEn: new Date().toISOString(),
      nombreInscripto: 'Persona Ficticia',
      cursoTitulo: 'Curso ficticio',
      monto: '10.00',
      medioPago: 'Efectivo ficticio',
    };
    const repo = {
      buscarInscripcion: jest
        .fn()
        .mockResolvedValueOnce(inscripcionBase())
        .mockResolvedValue(inscripcionBase({ comprobante })),
    };
    const { service, repo: repoMock, auditoria } = crearServicio(repo);
    const resultado = await ejecutar(sesionTesoreria(), () =>
      service.registrarCobro(INSCRIPCION_ID, { medioPago: 'Efectivo ficticio' }),
    );
    expect(resultado.numero).toBe('1');
    expect(repoMock.insertarMovimientoInscripcion).toHaveBeenCalled();
    expect(repoMock.marcarCobroInscripcion).toHaveBeenCalled();
    expect(repoMock.insertarComprobante).toHaveBeenCalled();
    expect(auditoria.registrar).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ accion: 'inscripcion.cobrar' }),
    );
  });
});
