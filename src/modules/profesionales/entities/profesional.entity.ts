export type EstadoHabilitacion = 'habilitado' | 'no_habilitado' | 'pendiente';

export type DatosPlanos = Record<string, string | number | boolean | null>;

export type ProfesionalEntity = {
  id: string;
  tenantId: string;
  userId: string | null;
  nombreCompleto: string;
  matricula: string;
  estadoHabilitacion: EstadoHabilitacion;
  datos: DatosPlanos;
  nombre: string | null;
  apellido: string | null;
  fechaAltaMatricula: string | null;
  fotoUrl: string | null;
  especialidades: string[];
  lugarAtencion: string | null;
  creadoEn: string;
  actualizadoEn: string;
};

export type ProfesionalResumenEntity = Pick<
  ProfesionalEntity,
  'id' | 'nombreCompleto' | 'matricula' | 'estadoHabilitacion'
>;

export type DatosPersonalesEntity = {
  dni: string | null;
  fechaNacimiento: string | null;
  telefono: string | null;
  email: string | null;
  domicilio: string | null;
};

export type FormacionEntity = {
  id: string;
  tipo: 'curso' | 'titulo' | 'certificacion';
  titulo: string;
  institucion: string;
  fecha: string | null;
  anio: number | null;
  horas: number | null;
  detalle: string | null;
  documentoId: string | null;
  tieneRespaldo: boolean;
};

export type TipoDocumentoFaltanteEntity = {
  id: string;
  codigo: string;
  nombre: string;
};

export type DocumentoParaFaltantesEntity = {
  tipoDocumentoId: string;
  estado: 'presentado' | 'faltante';
  anio: number | null;
};

export type CredencialResumenEntity = {
  id: string;
  emitidaEn: string;
};
