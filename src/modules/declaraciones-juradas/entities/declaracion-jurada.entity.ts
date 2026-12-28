/** Entidades de la declaración jurada de atención (RN-3.25 a RN-3.30, ADR 0032). */

export const MODALIDADES_ATENCION = ['consultorio', 'domicilio', 'ambos'] as const;
export type ModalidadAtencion = (typeof MODALIDADES_ATENCION)[number];

export const ESTADOS_DECLARACION = ['vigente', 'reemplazada'] as const;
export type EstadoDeclaracion = (typeof ESTADOS_DECLARACION)[number];

export type DeclaracionJuradaTextoEntidad = {
  id: string;
  version: number;
  texto: string;
  vigente: boolean;
  creadoEn: string;
};

export type EvidenciaAceptacion = {
  ip: string | null;
  userAgent: string | null;
};

export type DeclaracionJuradaEntidad = {
  id: string;
  profesionalId: string;
  textoId: string;
  textoVersion: number;
  textoSnapshot: string;
  modalidad: ModalidadAtencion;
  /** Detalle interno/legal de consultorio(s)/localidad(es): jamás público. */
  detalle: string | null;
  metodo: string;
  evidencia: EvidenciaAceptacion;
  usuarioId: string;
  aceptadaEn: string;
  estado: EstadoDeclaracion;
};
