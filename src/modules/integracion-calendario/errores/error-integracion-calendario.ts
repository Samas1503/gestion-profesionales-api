/**
 * Códigos de error propios de la integración Google Calendar (anexo §11).
 * No están en CATALOGO_ERRORES porque ese archivo es compartido por todo el
 * sistema: el catálogo local lo serializa CalendarioProblemFilter con el mismo
 * formato application/problem+json.
 */
export const CODIGOS_INTEGRACION_CALENDARIO = {
  INTEGRACION_YA_CONECTADA: {
    status: 409,
    titulo: 'Ya existe una conexión activa de Google Calendar',
  },
  INTEGRACION_DESHABILITADA: {
    status: 503,
    titulo: 'La integración con Google Calendar no está configurada en este entorno',
  },
} as const;

export type CodigoIntegracionCalendario = keyof typeof CODIGOS_INTEGRACION_CALENDARIO;

/** Error de dominio de la integración; lo captura CalendarioProblemFilter. */
export class ErrorIntegracionCalendario extends Error {
  constructor(
    public readonly codigo: CodigoIntegracionCalendario,
    public readonly detalle?: string,
  ) {
    super(detalle ?? CODIGOS_INTEGRACION_CALENDARIO[codigo].titulo);
    this.name = 'ErrorIntegracionCalendario';
  }
}
