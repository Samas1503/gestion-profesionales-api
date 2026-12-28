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
  /** Archivo imagen más reciente del contenido (portada); lo resuelve el service. */
  portadaArchivoId?: string | null;
  creadoEn: string;
  actualizadoEn: string;
};

export type DisertantePublicoEntidad = {
  nombreCompleto: string;
  tituloProfesional: string | null;
  presentacion: string | null;
  orden: number;
};

export type ConvocatoriaPublicaEntidad = {
  apertura: string;
  cierre: string;
  cupo: number | null;
  destinatarios: string[];
  costo: string | null;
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
  /** Si tiene una imagen de portada servible en la ruta pública. */
  tienePortada: boolean;
  /** Solo en el detalle público de cursos/eventos. */
  disertantes?: DisertantePublicoEntidad[];
  /** Solo en el detalle público de cursos con convocatoria configurada. */
  convocatoria?: ConvocatoriaPublicaEntidad | null;
};
