export const DESTINATARIOS_CONVOCATORIA = [
  'matriculados',
  'no_matriculados',
  'estudiantes',
] as const;
export type DestinatarioConvocatoria = (typeof DESTINATARIOS_CONVOCATORIA)[number];

export const TIPOS_INSCRIPTO = ['matriculado', 'no_matriculado', 'estudiante'] as const;
export type TipoInscripto = (typeof TIPOS_INSCRIPTO)[number];

export const ESTADOS_INSCRIPCION = ['registrada', 'confirmada', 'cancelada'] as const;
export type EstadoInscripcion = (typeof ESTADOS_INSCRIPCION)[number];

export type DisertanteEntidad = {
  id: string;
  profesionalId: string | null;
  nombreCompleto: string;
  tituloProfesional: string | null;
  presentacion: string | null;
  esExterno: boolean;
  creadoEn: string;
  actualizadoEn: string;
};

export type DisertanteAsignadoEntidad = DisertanteEntidad & { orden: number };

export type ConvocatoriaEntidad = {
  id: string;
  contenidoId: string;
  apertura: string;
  cierre: string;
  cupo: number | null;
  destinatarios: DestinatarioConvocatoria[];
  costo: string | null;
  creadoEn: string;
  actualizadoEn: string;
};

export type ComprobanteInternoEntidad = {
  id: string;
  inscripcionId: string;
  movimientoId: string;
  numero: string;
  emitidoEn: string;
  nombreInscripto: string;
  cursoTitulo: string;
  monto: string;
  medioPago: string;
};

export type InscripcionEntidad = {
  id: string;
  convocatoriaId: string;
  contenidoId: string;
  cursoTitulo: string;
  tipoInscripto: TipoInscripto;
  profesionalId: string | null;
  nombreCompleto: string;
  email: string | null;
  telefono: string | null;
  estado: EstadoInscripcion;
  movimientoId: string | null;
  registradaPor: string | null;
  registradaEn: string;
  canceladaEn: string | null;
  motivoCancelacion: string | null;
  costo: string | null;
  comprobante: ComprobanteInternoEntidad | null;
};

export type ResumenInscripcionesEntidad = {
  convocatoriaId: string;
  cupo: number | null;
  ocupadas: number;
  disponibles: number | null;
  registradas: number;
  confirmadas: number;
  canceladas: number;
};
