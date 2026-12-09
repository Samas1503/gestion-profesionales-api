export type EstadoDocumento = 'presentado' | 'faltante';

export const ESTADOS_DOCUMENTO: readonly EstadoDocumento[] = ['presentado', 'faltante'];

/** Documento con el tipo embebido, como lo devuelve la API (Documento de §7). */
export type DocumentoEntity = {
  id: string;
  profesionalId: string;
  tipoDocumento: { id: string; codigo: string; nombre: string };
  estado: EstadoDocumento;
  anio: number | null;
  presentadoEn: string | null;
  creadoEn: string;
  actualizadoEn: string;
};

export type TipoFaltanteEntity = { id: string; codigo: string; nombre: string };

export type FaltanteProfesionalEntity = {
  profesional: { id: string; nombreCompleto: string; matricula: string };
  tiposFaltantes: TipoFaltanteEntity[];
};
