import { EstadoHabilitacion } from './mapeo/tipos-mapeo';

export type ValorDocumento = {
  estado: 'presentado' | 'faltante';
  anio: number | null;
};

/** Una fila del CSV ya traducida por la capa de mapeo, con su origen. */
export type FilaNormalizada = {
  fuente: string;
  /** Número de fila del archivo contando el encabezado como fila 1. */
  fila: number;
  matricula: string;
  nombreCompleto?: string;
  nombre?: string;
  apellido?: string;
  estadoHabilitacion?: EstadoHabilitacion;
  fechaAltaMatricula?: string;
  especialidades: string[];
  lugarAtencion?: string;
  datosPersonales: {
    dni?: string;
    fechaNacimiento?: string;
    telefono?: string;
    email?: string;
    domicilio?: string;
  };
  /** Clave: código del tipo de documento. */
  documentos: Record<string, ValorDocumento>;
  /** Columnas sin mapeo: van a profesionales.datos con el encabezado original. */
  datosNoMapeados: Record<string, string>;
  // TODO(padron): la formación todavía no tiene mapeo definitivo; el tipo de
  // fila ya lo admite para cuando llegue el padrón real.
  formacion?: Record<string, unknown>[];
};

export type ErrorFila = {
  fuente: string;
  fila: number;
  motivo: 'matricula_faltante' | 'estado_invalido' | 'documento_invalido';
};

export type ConflictoTipo =
  'matricula_repetida' | 'nombre_distinto' | 'habilitacion_distinta' | 'documento_contradictorio';

/**
 * Un conflicto identificado sin valores personales: solo id, tipo, campo del
 * modelo, fuentes y números de fila. La matrícula tampoco aparece.
 */
export type Conflicto = {
  id: string;
  tipo: ConflictoTipo;
  campo: string;
  fuentes: string[];
  filas: { fuente: string; fila: number }[];
};

/** Resolución humana de un conflicto: elige fuente, valor literal o fila. */
export type Resolucion = {
  fuente?: string;
  valor?: string;
  fila?: number;
};

export type RegistroFusionado = {
  matricula: string;
  nombreCompleto: string;
  nombre?: string;
  apellido?: string;
  estadoHabilitacion: EstadoHabilitacion;
  fechaAltaMatricula?: string;
  especialidades: string[];
  lugarAtencion?: string;
  datosPersonales: FilaNormalizada['datosPersonales'];
  documentos: Record<string, ValorDocumento>;
  /** Incluye las claves no mapeadas y `_origen.<campo>` con la fuente de cada valor. */
  datos: Record<string, unknown>;
};

export type ConteosImportacion = {
  fuentes: number;
  filasLeidas: number;
  filasConError: number;
  matriculas: number;
  matriculasConConflicto: number;
  conflictos: number;
  legajosInsertados: number;
  legajosActualizados: number;
  documentosEscritos: number;
  tiposDocumentoNuevos: number;
};

export type ReporteImportacion = {
  modo: 'simular' | 'aplicar';
  generadoEn: string;
  conteos: ConteosImportacion;
  conflictos: Conflicto[];
  errores: ErrorFila[];
};
