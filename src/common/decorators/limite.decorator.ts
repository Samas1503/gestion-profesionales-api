import { applyDecorators, SetMetadata } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
export type NombreLimite =
  'global' | 'auth' | 'verificacion' | 'publico' | 'reserva' | 'webhook' | 'formulario';

/**
 * Marca qué límite eligió la ruta. Los throttlers acotados a un flujo
 * (`reserva`, `webhook`) lo leen en su `skipIf` (ver app.module): sin la marca
 * no aplican, porque toda ruta sin `@Limite` queda sujeta a todos los
 * throttlers registrados y `reserva` (10/min) las ahogaría a todas.
 */
export const CLAVE_LIMITE_ELEGIDO = 'app:limite-elegido';

export const Limite = (nombre: NombreLimite) =>
  applyDecorators(
    SetMetadata(CLAVE_LIMITE_ELEGIDO, nombre),
    SkipThrottle({
      global: nombre !== 'global',
      auth: nombre !== 'auth',
      verificacion: nombre !== 'verificacion',
      publico: nombre !== 'publico',
      reserva: nombre !== 'reserva',
      webhook: nombre !== 'webhook',
      formulario: nombre !== 'formulario',
      'formulario-dia': nombre !== 'formulario',
    }),
  );
