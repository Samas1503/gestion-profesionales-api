import { SkipThrottle } from '@nestjs/throttler';
export type NombreLimite = 'global' | 'auth' | 'verificacion' | 'publico';
export const Limite = (nombre: NombreLimite) =>
  SkipThrottle({
    global: nombre !== 'global',
    auth: nombre !== 'auth',
    verificacion: nombre !== 'verificacion',
    publico: nombre !== 'publico',
  });
