import { CodigoError, ErrorDeDominio } from '../common/errors/error-de-dominio';

export class ErrorDeBaseDeDatos extends Error {
  constructor(
    message: string,
    public readonly codigo: string,
    public readonly restriccion?: string,
  ) {
    super(message);
  }
}

export function traducirViolacion(error: unknown, mapa: Record<string, CodigoError>): never {
  if (error instanceof ErrorDeBaseDeDatos && error.restriccion && mapa[error.restriccion]) {
    throw new ErrorDeDominio(mapa[error.restriccion]);
  }
  throw error;
}
