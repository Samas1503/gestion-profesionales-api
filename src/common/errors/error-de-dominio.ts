import { CATALOGO_ERRORES, CodigoError } from './catalogo-errores';
export type { CodigoError } from './catalogo-errores';
export class ErrorDeDominio extends Error {
  constructor(
    public readonly codigo: CodigoError,
    public readonly detalle?: string,
    public readonly extensiones?: Record<string, unknown>,
  ) {
    super(detalle ?? CATALOGO_ERRORES[codigo].titulo);
  }
}
