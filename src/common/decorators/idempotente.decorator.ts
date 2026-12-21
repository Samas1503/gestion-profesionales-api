import { SetMetadata } from '@nestjs/common';
export const CLAVE_IDEMPOTENTE = 'idempotente';
export const Idempotente = (opciones: { requerida: boolean }) =>
  SetMetadata(CLAVE_IDEMPOTENTE, opciones);
