/**
 * Segundos del header Retry-After en respuestas 429.
 * Todos los throttlers con nombre de RN-0.22 usan ventanas de 60 segundos,
 * así que 60 es la cota superior del tiempo de espera.
 */
export const RETRY_AFTER_SEGUNDOS = 60;
