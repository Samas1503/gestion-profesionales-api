/**
 * Entidades de dominio del módulo turnos (etapa 2). Tiempos como instantes
 * ISO 8601; las franjas de horario se guardan en minutos desde medianoche en
 * la zona del tenant, igual que en la tabla `horarios`.
 */

export const ESTADOS_TURNO = ['nuevo', 'reservado', 'confirmado', 'cancelado'] as const;
export type EstadoTurno = (typeof ESTADOS_TURNO)[number];

/** HU-2.1: única información pública del profesional con agenda. */
export type ProfesionalAgendaEntidad = {
  id: string;
  nombreCompleto: string;
};

/** Hueco libre calculado por la función tenant-local `disponibilidad`. */
export type HuecoEntidad = {
  inicio: string;
  fin: string;
};

/** Paciente mínimo visible en la agenda del profesional. */
export type PacienteAgendaEntidad = {
  id: string;
  nombreCompleto: string | null;
  documentoTipo: string;
  documentoNumero: string;
};

export type TurnoAgendaEntidad = {
  id: string;
  inicio: string;
  fin: string;
  estado: EstadoTurno;
  origen: string;
  profesionalId: string;
  paciente: PacienteAgendaEntidad;
  /** True si el turno o la ficha del paciente tienen contacto; nunca expone el número. */
  telefonoContactoCargado: boolean;
  /**
   * RN-2.11: el turno quedó fuera de la franja vigente después de una
   * reconfiguración de horarios. Nunca bloquea al profesional: es una marca.
   */
  fueraDeHorario: boolean;
};

/** Resumen autenticado de un paciente que ya comparte agenda con el profesional. */
export type PacienteProfesionalResumenEntidad = {
  id: string;
  nombreCompleto: string | null;
  documentoTipo: string;
  documentoNumero: string;
  /** True si hay teléfono usable en la ficha mínima o en algún turno; nunca el número. */
  telefonoContactoCargado: boolean;
  /** Turnos no eliminados con el profesional, incluidos cancelados como historial. */
  totalTurnos: number;
  /** Último inicio pasado/actual de un turno vigente (`nuevo`, `reservado` o `confirmado`). */
  ultimoTurnoEn: string | null;
  /** Próximo inicio futuro de un turno vigente (`nuevo`, `reservado` o `confirmado`). */
  proximoTurnoEn: string | null;
  /** Clave interna del orden de paginación; nunca se serializa en la API. */
  orden: string;
};

/** Respuesta de la reserva pública (HU-2.3). */
export type ReservaConfirmadaEntidad = {
  turnoId: string;
  inicio: string;
  fin: string;
  estado: EstadoTurno;
  profesional: { id: string; nombreCompleto: string };
};

/** Franja semanal de `horarios` en minutos desde medianoche (zona tenant). */
export type FranjaEntidad = {
  diaSemana: number;
  horaInicioMin: number;
  horaFinMin: number;
  duracionTurnoMinutos: number;
  vigenciaDesde: string | null;
  vigenciaHasta: string | null;
};

export type BloqueoEntidad = {
  id: string;
  inicio: string;
  fin: string;
  motivo: string | null;
};
