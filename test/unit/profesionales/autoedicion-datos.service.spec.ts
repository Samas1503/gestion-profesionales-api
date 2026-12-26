import { ConfigService } from '@nestjs/config';
import { contextoRequest, Sesion } from '../../../src/common/contexto/contexto-request';
import { ErrorDeDominio } from '../../../src/common/errors/error-de-dominio';
import { CursorService } from '../../../src/common/pagination/cursor.service';
import { Trx } from '../../../src/database/db-driver';
import { TransactionRunner } from '../../../src/database/transaction-runner';
import { AuditoriaService } from '../../../src/modules/auditoria/auditoria.service';
import { DatosPersonalesPropiosCambiosDto } from '../../../src/modules/profesionales/dto/datos-personales.dto';
import { ProfesionalEntity } from '../../../src/modules/profesionales/entities/profesional.entity';
import { ProfesionalesRepository } from '../../../src/modules/profesionales/repositories/profesionales.repository';
import { ProfesionalesService } from '../../../src/modules/profesionales/services/profesionales.service';

const TENANT_ID = '10000000-0000-4000-8000-000000000001';
const PROFESIONAL_ID = '30000000-0000-4000-8000-000000000001';
const OTRO_PROFESIONAL_ID = '30000000-0000-4000-8000-000000000002';

function sesionProfesional(profesionalId: string | null = PROFESIONAL_ID): Sesion {
  return {
    userId: '20000000-0000-4000-8000-000000000001',
    tenant: { id: TENANT_ID, slug: 'colegio-demo', nombre: 'Colegio Demo' },
    roles: ['profesional'],
    profesionalId,
    permisos: [{ codigo: 'datos_personales.actualizar_propio', alcance: 'propio' }],
  };
}

function profesionalVinculado(): ProfesionalEntity {
  return {
    id: PROFESIONAL_ID,
    tenantId: TENANT_ID,
    userId: '20000000-0000-4000-8000-000000000001',
    nombreCompleto: 'Juana Ejemplo',
    matricula: 'MP-0001',
    estadoHabilitacion: 'habilitado',
    datos: {},
    nombre: 'Juana',
    apellido: 'Ejemplo',
    fechaAltaMatricula: '2020-01-01',
    fotoUrl: null,
    especialidades: [],
    lugarAtencion: null,
    localidad: null,
    creadoEn: '2020-01-01T00:00:00.000Z',
    actualizadoEn: '2020-01-01T00:00:00.000Z',
  };
}

function crearServicio() {
  const trx = {} as Trx;
  const repo = {
    obtenerPorId: jest.fn().mockResolvedValue(profesionalVinculado()),
    upsertDatosPersonales: jest.fn().mockResolvedValue(undefined),
    listarTiposObligatorios: jest.fn().mockResolvedValue([]),
    documentosDeProfesional: jest.fn().mockResolvedValue([]),
    formacionesDeProfesional: jest.fn().mockResolvedValue([]),
    obtenerDatosPersonales: jest.fn().mockResolvedValue({
      dni: '00.000.001',
      fechaNacimiento: null,
      telefono: '+540000000001',
      email: 'juana.ejemplo@ejemplo.invalid',
      domicilio: null,
    }),
  };
  const auditoria = { registrar: jest.fn().mockResolvedValue(undefined) };
  const runEnTenant = jest.fn((fn: (trxInterno: Trx) => Promise<unknown>) => fn(trx));
  const service = new ProfesionalesService(
    { runEnTenant } as unknown as TransactionRunner,
    repo as unknown as ProfesionalesRepository,
    auditoria as unknown as AuditoriaService,
    {} as unknown as CursorService,
    {} as unknown as ConfigService,
  );
  return { service, repo, auditoria, runEnTenant, trx };
}

function ejecutar<T>(sesion: Sesion, fn: () => Promise<T>): Promise<T> {
  return contextoRequest.run({ requestId: 'unit-autoedicion', sesion }, fn);
}

describe('ProfesionalesService.actualizarPropio', () => {
  it('usa solo el profesionalId de sesión y audita nombres sin valores', async () => {
    const { service, repo, auditoria, trx } = crearServicio();
    const entrada: DatosPersonalesPropiosCambiosDto = {
      email: 'otra.ejemplo@ejemplo.invalid',
      telefono: null,
    };

    const res = await ejecutar(sesionProfesional(), () => service.actualizarPropio(entrada));

    expect(repo.obtenerPorId).toHaveBeenCalledWith(trx, TENANT_ID, PROFESIONAL_ID);
    expect(repo.upsertDatosPersonales).toHaveBeenCalledWith(trx, TENANT_ID, PROFESIONAL_ID, {
      email: 'otra.ejemplo@ejemplo.invalid',
      telefono: null,
    });
    expect(res.id).toBe(PROFESIONAL_ID);
    const evento = auditoria.registrar.mock.calls.find(
      ([, e]) => e.accion === 'datos_personales.actualizar_propio',
    )?.[1];
    expect(evento).toMatchObject({
      recursoTipo: 'datos_personales',
      recursoId: PROFESIONAL_ID,
      detalle: { campos: ['email', 'telefono'] },
    });
    expect(JSON.stringify(evento)).not.toContain('otra.ejemplo@ejemplo.invalid');
    expect(JSON.stringify(evento)).not.toContain('00.000.999');
  });

  it('sin legajo vinculado devuelve PROFESIONAL_NO_VINCULADO antes de abrir transacción', async () => {
    const { service, runEnTenant } = crearServicio();
    await expect(
      ejecutar(sesionProfesional(null), () =>
        service.actualizarPropio({ telefono: '+540000000001' }),
      ),
    ).rejects.toMatchObject<Partial<ErrorDeDominio>>({ codigo: 'PROFESIONAL_NO_VINCULADO' });
    expect(runEnTenant).not.toHaveBeenCalled();
  });

  it('una clave ajena mezclada con cambios válidos rechaza todo antes de abrir transacción', async () => {
    const { service, runEnTenant } = crearServicio();
    const entrada = {
      email: 'otra.ejemplo@ejemplo.invalid',
      profesionalId: OTRO_PROFESIONAL_ID,
    } as unknown as DatosPersonalesPropiosCambiosDto;
    await expect(
      ejecutar(sesionProfesional(), () => service.actualizarPropio(entrada)),
    ).rejects.toMatchObject<Partial<ErrorDeDominio>>({ codigo: 'SOLICITUD_INVALIDA' });
    expect(runEnTenant).not.toHaveBeenCalled();
  });

  it.each([null, [], 'texto'])(
    'una entrada que no es objeto devuelve SOLICITUD_INVALIDA antes de abrir transacción',
    async (entradaCruda) => {
      const { service, runEnTenant } = crearServicio();
      const entrada = entradaCruda as unknown as DatosPersonalesPropiosCambiosDto;
      await expect(
        ejecutar(sesionProfesional(), () => service.actualizarPropio(entrada)),
      ).rejects.toMatchObject<Partial<ErrorDeDominio>>({ codigo: 'SOLICITUD_INVALIDA' });
      expect(runEnTenant).not.toHaveBeenCalled();
    },
  );

  it('sin campos permitidos devuelve SOLICITUD_INVALIDA antes de abrir transacción', async () => {
    const { service, runEnTenant } = crearServicio();
    const entrada = { dni: '00.000.999' } as unknown as DatosPersonalesPropiosCambiosDto;
    await expect(
      ejecutar(sesionProfesional(), () => service.actualizarPropio(entrada)),
    ).rejects.toMatchObject<Partial<ErrorDeDominio>>({ codigo: 'SOLICITUD_INVALIDA' });
    expect(runEnTenant).not.toHaveBeenCalled();
  });
});
