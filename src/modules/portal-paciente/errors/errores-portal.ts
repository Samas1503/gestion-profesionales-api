/**
 * Errores de dominio propios del portal del paciente.
 *
 * El catálogo compartido (src/common/errors) es de otro frente de trabajo y
 * todavía no tiene los códigos de agenda de la spec §8 (TURNO_SUPERPUESTO,
 * FUERA_DE_HORARIO, TRANSICION_INVALIDA). Para no editar archivos fuera del
 * alcance, el módulo define su catálogo local y el filtro
 * `ErroresPortalFilter` lo serializa con el mismo formato problem+json del
 * filtro global. Si el catálogo compartido suma estos códigos, esta clase se
 * puede retirar y usar ErrorDeDominio.
 */
export const ERRORES_PORTAL = {
  TURNO_SUPERPUESTO: { status: 409, titulo: 'Conflicto' },
  FUERA_DE_HORARIO: { status: 422, titulo: 'Regla de negocio' },
  TRANSICION_INVALIDA: { status: 422, titulo: 'Regla de negocio' },
} as const;

export type CodigoErrorPortal = keyof typeof ERRORES_PORTAL;

export class ErrorDePortal extends Error {
  constructor(
    public readonly codigo: CodigoErrorPortal,
    public readonly detalle?: string,
  ) {
    super(detalle ?? ERRORES_PORTAL[codigo].titulo);
    this.name = 'ErrorDePortal';
  }
}
