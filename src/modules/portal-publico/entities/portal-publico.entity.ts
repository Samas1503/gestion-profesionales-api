/**
 * Entidades del portal público (WI-P). Son exactamente las columnas que
 * devuelven las funciones SECURITY DEFINER (D20): nunca datos personales,
 * contacto, `datos` ni `userId`.
 */

export type EstadoHabilitacionPublica = 'habilitado' | 'no_habilitado' | 'pendiente';

/** Ítem del padrón público (RN-3.1): sin `id` ni ningún otro campo. */
export type PadronItemEntidad = {
  nombreCompleto: string;
  matricula: string;
};

export type PerfilPublicoResumenEntidad = {
  id: string;
  nombreCompleto: string;
  matricula: string;
  estadoHabilitacion: EstadoHabilitacionPublica;
  fotoUrl: string | null;
  especialidades: string[];
};

export type TipoFormacion = 'curso' | 'titulo' | 'certificacion';

export type FormacionPublicaEntidad = {
  tipo: TipoFormacion;
  titulo: string;
  institucion: string;
  fecha: string | null;
  anio: number | null;
  horas: number | null;
  detalle: string | null;
  tieneRespaldo: boolean;
};
