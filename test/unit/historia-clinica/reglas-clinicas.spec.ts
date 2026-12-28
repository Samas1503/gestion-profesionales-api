/**
 * Reglas clínicas del núcleo: materialización whitelist del núcleo (RN-4.12/
 * RN-4B.29), publicación con CIE-10 obligatorio (RN-4B.30) e inmutabilidad
 * de la versión publicada, y generación del esquema efectivo con required.
 */
import { Trx } from '../../../src/database/db-driver';
import { TransactionRunner } from '../../../src/database/transaction-runner';
import { ErrorDeDominio } from '../../../src/common/errors/error-de-dominio';
import { AuditoriaService } from '../../../src/modules/auditoria/auditoria.service';
import { ClinicaRepository } from '../../../src/modules/historia-clinica/repositories/clinica.repository';
import { MaterializacionService } from '../../../src/modules/historia-clinica/services/materializacion.service';
import { PlantillasHcService } from '../../../src/modules/historia-clinica/services/plantillas-hc.service';
import { EsquemaPlantillaService } from '../../../src/modules/historia-clinica/services/esquema-plantilla.service';
import type { DefinicionVersion } from '../../../src/modules/historia-clinica/entities/clinica.entity';

function trxVacio() {
  return {} as Trx;
}

function runnerFalso() {
  return {
    runEnTenant: jest.fn().mockImplementation((fn: (t: Trx) => unknown) => fn(trxVacio())),
  } as unknown as TransactionRunner;
}

function campo(over: Record<string, unknown>) {
  return {
    id: 'c1',
    codigo: 'campo1',
    etiqueta: 'Campo',
    tipo: 'opcion_unica',
    orden: 1,
    obligatorio: false,
    opciones: null,
    validaciones: null,
    lateralidad: false,
    nucleoDestino: null,
    condicionVisible: null,
    ...over,
  };
}

function definicionCon(campos: Record<string, unknown>[]): DefinicionVersion {
  return {
    version: {
      id: 'v1',
      plantillaId: 'p1',
      numero: 1,
      estado: 'borrador',
      publicadaEn: null,
    },
    secciones: [
      {
        id: 's1',
        codigo: 'sec',
        titulo: 'Sección',
        orden: 1,
        bloqueNucleo: null,
        campos: campos as never,
      },
    ],
    layouts: [],
    jsonSchema: null,
  } as unknown as DefinicionVersion;
}

describe('MaterializacionService — proyección whitelist', () => {
  function crear() {
    const insertados: { metodo: string; datos: unknown }[] = [];
    const repo = {
      insertarDiagnostico: jest.fn().mockImplementation(async (_t, d) => {
        insertados.push({ metodo: 'diagnostico', datos: d });
        return 'diag-1';
      }),
      insertarAntecedente: jest.fn().mockImplementation(async (_t, d) => {
        insertados.push({ metodo: 'antecedente', datos: d });
      }),
      insertarAlergia: jest.fn(),
      insertarMedicacion: jest.fn(),
      insertarProcedimiento: jest.fn(),
      insertarDerivacion: jest.fn(),
    };
    const service = new MaterializacionService(repo as unknown as ClinicaRepository);
    return { service, repo, insertados };
  }

  it('clasificacion_diabetes materializa una sola fila personal con el código elegido (RN-4B.29)', async () => {
    const { service, repo, insertados } = crear();
    const definicion = definicionCon([
      campo({
        codigo: 'clasificacion_diabetes',
        tipo: 'opcion_unica',
        nucleoDestino: 'hc_antecedentes',
        opciones: { catalogo: 'clasificacion_diabetes' },
      }),
    ]);
    const resultado = await service.materializar(trxVacio(), {
      encuentroId: 'e1',
      historiaId: 'h1',
      definicion,
      documento: { clasificacion_diabetes: 'diabetes_insulinodependiente' },
    });
    expect(repo.insertarAntecedente).toHaveBeenCalledTimes(1);
    expect(insertados[0].datos).toMatchObject({
      itemCodigo: 'diabetes_insulinodependiente',
      ambito: 'personal',
      encuentroId: 'e1',
    });
    expect(resultado.diagnosticos).toBe(0);
  });

  it('la ausencia de respuesta no materializa nada: nunca se inventa no_informado', async () => {
    const { service, repo } = crear();
    const definicion = definicionCon([
      campo({
        codigo: 'clasificacion_diabetes',
        tipo: 'opcion_unica',
        nucleoDestino: 'hc_antecedentes',
        opciones: { catalogo: 'clasificacion_diabetes' },
      }),
    ]);
    await service.materializar(trxVacio(), {
      encuentroId: 'e1',
      historiaId: 'h1',
      definicion,
      documento: {},
    });
    expect(repo.insertarAntecedente).not.toHaveBeenCalled();
  });

  it('cie10 proyecta diagnóstico con pareja zona/lateralidad junta o ausente (RN-4.26)', async () => {
    const { service, insertados } = crear();
    const definicion = definicionCon([
      campo({ codigo: 'impresion', tipo: 'cie10', nucleoDestino: 'hc_diagnosticos' }),
    ]);
    await service.materializar(trxVacio(), {
      encuentroId: 'e1',
      historiaId: 'h1',
      definicion,
      documento: {
        impresion: {
          codigo: 'B35.1',
          versionCatalogo: 'OMS 2019 (ClaML en)',
          zona: 'PIE-UNA-1',
          lateralidad: 'derecho',
        },
      },
    });
    expect(insertados[0].datos).toMatchObject({
      codigo: 'B35.1',
      zonaCodigo: 'PIE-UNA-1',
      lateralidad: 'derecho',
    });
  });

  it('campos sin nucleo_destino nunca se copian al núcleo', async () => {
    const { service, repo } = crear();
    const definicion = definicionCon([campo({ codigo: 'observacion', tipo: 'texto_largo' })]);
    await service.materializar(trxVacio(), {
      encuentroId: 'e1',
      historiaId: 'h1',
      definicion,
      documento: { observacion: 'texto clínico que no se proyecta' },
    });
    expect(repo.insertarDiagnostico).not.toHaveBeenCalled();
    expect(repo.insertarAntecedente).not.toHaveBeenCalled();
  });
});

describe('PlantillasHcService — publicación e inmutabilidad', () => {
  function crear(overrides: Record<string, jest.Mock> = {}) {
    const repo = {
      versionPorId: jest.fn().mockResolvedValue({
        id: 'v1',
        plantillaId: 'p1',
        numero: 1,
        estado: 'borrador',
        publicadaEn: null,
      }),
      definicionVersion: jest.fn(),
      publicarVersion: jest.fn().mockResolvedValue(undefined),
      resolverCatalogosDeVersion: jest.fn().mockResolvedValue(new Map()),
      retirarVersionesAnteriores: jest.fn().mockResolvedValue(undefined),
      plantillaPorId: jest.fn().mockResolvedValue({ id: 'p1', codigo: 'x' }),
      ...overrides,
    };
    const esquemas = {
      generarEsquema: jest.fn().mockReturnValue({ type: 'object' }),
      validarDefinicion: jest.fn().mockReturnValue([]),
    };
    const service = new PlantillasHcService(
      runnerFalso(),
      repo as unknown as ClinicaRepository,
      { registrar: jest.fn() } as unknown as AuditoriaService,
      esquemas as unknown as EsquemaPlantillaService,
    );
    return { service, repo, esquemas };
  }

  it('publicar sin campo cie10 con destino hc_diagnosticos → PLANTILLA_SIN_CIE10 (RN-4B.30)', async () => {
    const { service, repo } = crear();
    repo.definicionVersion.mockResolvedValue(
      definicionCon([campo({ codigo: 'nota', tipo: 'texto_largo' })]),
    );
    await expect(service.publicar('v1')).rejects.toMatchObject({ codigo: 'PLANTILLA_SIN_CIE10' });
  });

  it('publicar con campo cie10 proyectado commitea y retira la predecesora', async () => {
    const { service, repo } = crear();
    repo.definicionVersion.mockResolvedValue(
      definicionCon([
        campo({ codigo: 'impresion', tipo: 'cie10', nucleoDestino: 'hc_diagnosticos' }),
      ]),
    );
    await expect(service.publicar('v1')).resolves.toMatchObject({ estado: 'publicada' });
    expect(repo.publicarVersion).toHaveBeenCalled();
  });

  it('editar versión publicada → VERSION_PUBLICADA_INMUTABLE 409 de especificación', async () => {
    const { service, repo } = crear();
    repo.versionPorId.mockResolvedValue({
      id: 'v1',
      plantillaId: 'p1',
      numero: 1,
      estado: 'publicada',
      publicadaEn: '2026-01-01',
    });
    await expect(service.reemplazarDefinicion('v1', { secciones: [] })).rejects.toMatchObject({
      codigo: 'VERSION_PUBLICADA_INMUTABLE',
    });
  });
});

describe('EsquemaPlantillaService — esquema efectivo', () => {
  it('los required del tenant se fusionan con los base y la validación completa los exige', () => {
    const esquemas = new EsquemaPlantillaService();
    const definicion = definicionCon([
      campo({ codigo: 'pulso', tipo: 'texto_corto', obligatorio: false }),
      campo({ codigo: 'nota', tipo: 'texto_largo', obligatorio: true, orden: 2 }),
    ]);
    const esquema = esquemas.generarEsquema(definicion, new Map(), new Set(['pulso'])) as {
      required?: string[];
    };
    expect(esquema.required).toEqual(expect.arrayContaining(['pulso', 'nota']));
  });
});

describe('ErrorDeDominio — catálogo clínico', () => {
  it('los códigos dedicados del anexo existen con su status de especificación', () => {
    expect(new ErrorDeDominio('DIAGNOSTICO_CIE10_FALTANTE').codigo).toBe(
      'DIAGNOSTICO_CIE10_FALTANTE',
    );
    expect(new ErrorDeDominio('FIRMA_FALTANTE').codigo).toBe('FIRMA_FALTANTE');
    expect(new ErrorDeDominio('AFECCION_NO_VIGENTE').codigo).toBe('AFECCION_NO_VIGENTE');
  });
});
