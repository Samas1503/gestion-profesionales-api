export const CONTEXTOS_ARCHIVO = [
  'usuarios/foto',
  'profesionales/foto',
  'documentos/legajo',
  'historias-clinicas/imagen',
  'contenidos/curso',
  'contenidos/evento',
  'contenidos/general',
] as const;

export type ContextoArchivo = (typeof CONTEXTOS_ARCHIVO)[number];

export type ArchivoEntity = {
  id: string;
  contexto: ContextoArchivo;
  entidadTipo: string | null;
  entidadId: string | null;
  nombreOriginal: string;
  mimeType: string;
  extension: string;
  tamanoBytes: number;
  sha256: string;
  rutaRelativa: string;
  subidoPor: string | null;
  creadoEn: string;
  actualizadoEn: string;
};

export type ArchivoMultipart = {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
};
