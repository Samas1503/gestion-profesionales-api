export type EstadoDocumento = 'presentado' | 'aprobado' | 'observado' | 'rechazado';

export const ESTADOS_DOCUMENTO: readonly EstadoDocumento[] = [
  'presentado',
  'aprobado',
  'observado',
  'rechazado',
];

export type SituacionDocumentoObligatorio =
  'sin_presentar' | 'en_revision' | 'observado' | 'rechazado';

/** Documento con el tipo embebido, como lo devuelve la API (Documento de §7). */
export type DocumentoEntity = {
  id: string;
  profesionalId: string;
  tipoDocumento: { id: string; codigo: string; nombre: string };
  estado: EstadoDocumento;
  anio: number | null;
  archivoId: string | null;
  motivoRevision: string | null;
  revisadoEn: string | null;
  presentadoEn: string | null;
  creadoEn: string;
  actualizadoEn: string;
};

export type TipoFaltanteEntity = {
  id: string;
  codigo: string;
  nombre: string;
  situacion: SituacionDocumentoObligatorio;
};

export type FaltanteProfesionalEntity = {
  profesional: { id: string; nombreCompleto: string; matricula: string };
  tiposFaltantes: TipoFaltanteEntity[];
};
