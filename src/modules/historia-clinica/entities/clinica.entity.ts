/** Entidades de dominio de la historia clínica (etapa 4). */

export type EstadoEncuentro = 'borrador' | 'cerrado';
export type TipoEncuentro = 'evaluacion_inicial' | 'control' | 'urgencia';
export type EstadoVersion = 'borrador' | 'publicada' | 'retirada';
export type Lateralidad = 'izquierdo' | 'derecho';
export type TipoAfeccionEvento = 'registrada' | 'actualizada' | 'resuelta' | 'anulada';

export interface PacienteClinicoEntidad {
  id: string;
  documentoTipo: string;
  documentoNumero: string;
  nombreCompleto: string | null;
  telefono: string | null;
  fechaNacimiento: string | null;
  ocupacion: string | null;
}

export interface HistoriaEntidad {
  id: string;
  pacienteId: string;
  profesionalId: string;
  numeroHistoria: number;
  creadoEn: string;
}

export interface EntradaEntidad {
  id: string;
  historiaId: string;
  encuentroId: string | null;
  profesionalId: string;
  nota: string;
  corrigeEntradaId: string | null;
  corregidaPor: string | null;
  datos: Record<string, unknown> | null;
  creadoEn: string;
  fichas: FichaEntidad[];
}

export interface FichaEntidad {
  id: string;
  zona: string;
  detalle: string | null;
}

export interface EncuentroEntidad {
  id: string;
  historiaId: string;
  profesionalId: string;
  turnoId: string | null;
  tipo: TipoEncuentro;
  motivo: string;
  tiempoEvolucion: string | null;
  plantillaVersionId: string;
  estado: EstadoEncuentro;
  cerradoEn: string | null;
  creadoEn: string;
}

export interface PlantillaEntidad {
  id: string;
  codigo: string;
  nombre: string;
  especialidad: string;
  versiones: VersionResumen[];
}

export interface VersionResumen {
  id: string;
  numero: number;
  estado: EstadoVersion;
  publicadaEn: string | null;
}

export interface CampoDefinicion {
  codigo: string;
  etiqueta: string;
  tipo: string;
  orden: number;
  obligatorio: boolean;
  opciones: unknown;
  validaciones: Record<string, unknown> | null;
  lateralidad: boolean;
  nucleoDestino: string | null;
  condicionVisible: unknown;
}

export interface SeccionDefinicion {
  codigo: string;
  titulo: string;
  orden: number;
  bloqueNucleo: string | null;
  campos: CampoDefinicion[];
}

export interface DefinicionVersion {
  versionId: string;
  plantillaId: string;
  numero: number;
  estado: EstadoVersion;
  especialidad: string;
  jsonSchema: Record<string, unknown> | null;
  secciones: SeccionDefinicion[];
}

export interface ConsentimientoEntidad {
  id: string;
  pacienteId: string;
  historiaId: string | null;
  profesionalId: string;
  plantillaVersionId: string;
  procedimientos: string[];
  autorizaFotos: boolean;
  responsableId: string | null;
  observaciones: string | null;
  estado: 'vigente' | 'revocado';
  revocadoEn: string | null;
  motivoRevocacion: string | null;
  creadoEn: string;
}

export interface FirmaEntidad {
  id: string;
  encuentroId: string | null;
  consentimientoId: string | null;
  firmante: 'paciente' | 'responsable' | 'profesional';
  trazo: unknown;
  imagenRef: string | null;
  firmadoEn: string;
}

export interface AfeccionVigenteEntidad {
  afeccionId: string;
  seq: number;
  historiaId: string;
  estado: 'vigente' | 'resuelta' | 'anulada';
  zonaId: string;
  codigoId: string;
  lateralidad: Lateralidad;
  severidad: string;
  nota: string | null;
  entradaId: string | null;
  fechaAtencion: string;
  profesionalId: string;
  actualizadaEn: string;
}

export const DOMINIO_DIABETES = [
  'sin_diabetes',
  'diabetes_insulinodependiente',
  'diabetes_no_insulinodependiente',
  'diabetes_no_informado',
] as const;

export type ClasificacionDiabetes = (typeof DOMINIO_DIABETES)[number];
