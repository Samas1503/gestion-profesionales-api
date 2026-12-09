export type TipoFormacion = 'curso' | 'titulo' | 'certificacion';

export const TIPOS_FORMACION: readonly TipoFormacion[] = ['curso', 'titulo', 'certificacion'];

/** Ítem de formación del legajo (D17). */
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
