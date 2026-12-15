export type TipoFormacion = 'especializacion' | 'diploma' | 'curso' | 'otro';

export const TIPOS_FORMACION: readonly TipoFormacion[] = [
  'especializacion',
  'diploma',
  'curso',
  'otro',
];

export type EstadoValidacionFormacion = 'pendiente' | 'validada';

/** Ítem de formación del legajo (D17, actualizado por RN-1.20/RN-1.21). */
export type FormacionEntity = {
  id: string;
  tipo: TipoFormacion;
  titulo: string;
  institucion: string;
  fecha: string | null;
  anio: number | null;
  horas: number | null;
  detalle: string | null;
  documentoId: string | null;
  tieneRespaldo: boolean;
  estadoValidacion: EstadoValidacionFormacion;
  validadaEn: string | null;
};

export type FormacionCambiosEntity = {
  tipo?: TipoFormacion;
  titulo?: string;
  institucion?: string;
  fecha?: string | null;
  anio?: number | null;
  horas?: number | null;
  detalle?: string | null;
  documentoId?: string | null;
};
