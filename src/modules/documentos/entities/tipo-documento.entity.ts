/** Catálogo de tipos de documento del tenant (etapa 1 §7). */
export type TipoDocumentoEntity = {
  id: string;
  codigo: string;
  nombre: string;
  obligatorio: boolean;
  creadoEn: string;
  actualizadoEn: string;
};
