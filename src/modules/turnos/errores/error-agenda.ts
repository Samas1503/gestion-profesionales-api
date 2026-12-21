/**
 * Códigos de error propios de la agenda (spec etapa 2 §8). No están en
 * CATALOGO_ERRORES porque ese archivo es compartido por todo el sistema y
 * este módulo no puede tocarlo: el catálogo local vive acá y lo serializa
 * AgendaProblemFilter con el mismo formato application/problem+json.
 */
export const CODIGOS_AGENDA = {
  TURNO_SUPERPUESTO: {
    status: 409,
    titulo: 'El turno se superpone con otra ocupación de la agenda',
  },
  INTERVALO_OCUPADO: {
    status: 409,
    titulo: 'El intervalo ya está ocupado por un turno u otro bloqueo',
  },
  FUERA_DE_HORARIO: {
    status: 422,
    titulo: 'El intervalo no coincide con un hueco de atención vigente',
  },
  TOPE_DE_TURNOS: {
    status: 422,
    titulo: 'El documento alcanzó el tope de turnos activos',
  },
  TRANSICION_INVALIDA: {
    status: 422,
    titulo: 'La transición no aplica al estado actual del turno',
  },
} as const;

export type CodigoAgenda = keyof typeof CODIGOS_AGENDA;

/**
 * Error de dominio con código propio de la agenda. Lo captura
 * AgendaProblemFilter (registrado con @UseFilters en los controllers del
 * módulo); cualquier otra excepción sigue al ProblemDetailsFilter global.
 */
export class ErrorAgenda extends Error {
  constructor(
    public readonly codigo: CodigoAgenda,
    public readonly detalle?: string,
  ) {
    super(detalle ?? CODIGOS_AGENDA[codigo].titulo);
    this.name = 'ErrorAgenda';
  }
}
