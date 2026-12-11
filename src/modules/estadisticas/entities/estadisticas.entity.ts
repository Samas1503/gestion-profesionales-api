/** Tipos de dominio de los bloques del tablero (GET /v1/estadisticas). */

export type ConteoPorEstadoLegajo = {
  habilitado: number;
  noHabilitado: number;
  pendiente: number;
};

export type ConteoPorAnio = { anio: number; cantidad: number };
export type ConteoPorLocalidad = { localidad: string; cantidad: number };
export type ConteoPorEspecialidad = { especialidad: string; cantidad: number };
export type ConteoPorMes = { mes: string; cantidad: number };
export type ConteoPorDia = { dia: string; cantidad: number };

export type BloqueLegajos = {
  total: number;
  porEstado: ConteoPorEstadoLegajo;
  altasPorAnio: ConteoPorAnio[];
  porLocalidad: ConteoPorLocalidad[];
  especialidades: ConteoPorEspecialidad[];
  sinFechaAlta: number;
};

export type BloqueCredenciales = {
  habilitados: number;
  conCredencialVigente: number;
  sinCredencialVigente: number;
  emitidasPorMes: ConteoPorMes[];
};

export type FaltantePorTipo = {
  tipoDocumentoId: string;
  codigo: string;
  nombre: string;
  cantidad: number;
};

export type BloqueDocumentacion = {
  anio: number;
  legajosConFaltantes: number;
  legajosCompletos: number;
  faltantesPorTipo: FaltantePorTipo[];
};

export type PublicadosBorradores = { publicados: number; borradores: number };

export type ConteoActividadesPorMes = { mes: string; cursos: number; eventos: number };

export type BloqueContenidos = {
  porTipo: {
    curso: PublicadosBorradores;
    evento: PublicadosBorradores;
    autoridad: PublicadosBorradores;
    legislacion: PublicadosBorradores;
  };
  proximos: number;
  actividadesPorMes: ConteoActividadesPorMes[];
};

export type ConteoPorEstadoUsuario = { pendiente: number; validado: number; rechazado: number };

export type BloqueUsuarios = {
  total: number;
  porEstado: ConteoPorEstadoUsuario;
  porRol: Record<string, number>;
};

export type ActividadReciente = {
  id: string;
  ocurridoEn: string;
  accion: string;
  recursoTipo: string;
  recursoId: string | null;
  actorRoles: string[];
};

export type BloqueActividad = {
  porDia: ConteoPorDia[];
  recientes: ActividadReciente[];
};

export type Estadisticas = {
  generadoEn: string;
  anio: number;
  legajos: BloqueLegajos | null;
  credenciales: BloqueCredenciales | null;
  documentacion: BloqueDocumentacion | null;
  contenidos: BloqueContenidos | null;
  usuarios: BloqueUsuarios | null;
  actividad: BloqueActividad | null;
};
