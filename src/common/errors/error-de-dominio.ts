import { CATALOGO_ERRORES, CodigoError } from './catalogo-errores';
export type { CodigoError } from './catalogo-errores';
export class ErrorDeDominio extends Error {
  constructor(
    public readonly codigo: CodigoError,
    public readonly detalle?: string,
  ) {
    super(detalle ?? CATALOGO_ERRORES[codigo].titulo);
  }
}
