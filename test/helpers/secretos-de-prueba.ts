import { randomBytes } from 'node:crypto';

/**
 * Secretos y tokens de prueba generados en cada corrida: nunca se escriben literales
 * de alta entropía en el repo (incidentes de GitGuardian del 2026-12-09).
 */
export function secretoAleatorio(): string {
  return randomBytes(32).toString('base64url');
}
