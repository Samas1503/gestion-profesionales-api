export type TipoContenido = 'autoridad' | 'legislacion' | 'curso' | 'evento';

export const TIPOS_CONTENIDO: readonly TipoContenido[] = [
  'autoridad',
  'legislacion',
  'curso',
  'evento',
];

/** Contenido con campos de administración (RN-3.3). */
export type ContenidoEntidad = {
  id: string;
  tipo: TipoContenido;
  titulo: string;
  cuerpo: string | null;
  inicio: string | null;
  fin: string | null;
  abiertoOtrasProvincias: boolean;
  publicado: boolean;
  creadoEn: string;
  actualizadoEn: string;
};

/** Contenido tal como lo ve el público (solo publicados, sin borrado lógico). */
export type ContenidoPublicoEntidad = {
  id: string;
  tipo: TipoContenido;
  titulo: string;
  cuerpo: string | null;
  inicio: string | null;
  fin: string | null;
  abiertoOtrasProvincias: boolean;
};
