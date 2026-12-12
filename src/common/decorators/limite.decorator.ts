import { SkipThrottle } from '@nestjs/throttler';
export type NombreLimite = 'global' | 'auth' | 'verificacion' | 'publico' | 'reserva' | 'webhook';
export const Limite = (nombre: NombreLimite) =>
  SkipThrottle({
    global: nombre !== 'global',
    auth: nombre !== 'auth',
    verificacion: nombre !== 'verificacion',
    publico: nombre !== 'publico',
    reserva: nombre !== 'reserva',
    webhook: nombre !== 'webhook',
  });
