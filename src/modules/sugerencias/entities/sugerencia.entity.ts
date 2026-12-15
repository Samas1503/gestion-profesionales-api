export type TipoSugerencia = 'queja' | 'sugerencia';
export type EstadoSugerencia = 'nueva' | 'en_revision' | 'respondida' | 'cerrada';

export type SugerenciaEntity = {
  id: string;
  tipo: TipoSugerencia;
  texto: string;
  estado: EstadoSugerencia;
  autor: { profesionalId: string; nombreCompleto: string };
  respuesta: string | null;
  respondidaPor: string | null;
  respondidaEn: string | null;
  cerradaEn: string | null;
  creadoEn: string;
};
