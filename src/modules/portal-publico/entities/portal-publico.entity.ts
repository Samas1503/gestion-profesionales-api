/**
 * Entidades del portal público (WI-P). Son exactamente las columnas que
 * devuelven las funciones SECURITY DEFINER (D20): nunca datos personales,
 * contacto, `datos` ni `userId`.
 */

export type EstadoHabilitacionPublica = 'habilitado' | 'no_habilitado' | 'pendiente';

/** Ítem del padrón público (RN-3.1 + RN-3.23): sin `id` ni ningún otro campo. */
export type PadronItemEntidad = {
  nombreCompleto: string;
  matricula: string;
  localidad: string | null;
};

export type PerfilPublicoResumenEntidad = {
  id: string;
  nombreCompleto: string;
  matricula: string;
  estadoHabilitacion: EstadoHabilitacionPublica;
  fotoUrl: string | null;
  localidad: string | null;
};

export type TipoFormacion = 'especializacion' | 'diploma' | 'curso' | 'otro';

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
