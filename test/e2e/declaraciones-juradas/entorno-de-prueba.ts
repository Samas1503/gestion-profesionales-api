/**
 * Límites altos de throttler para los tests e2e. Deben asignarse antes de
 * evaluar los módulos Nest porque @nestjs/config captura process.env al importar.
 */
process.env.THROTTLE_GLOBAL_POR_MINUTO = '100000';
process.env.THROTTLE_PUBLICO_POR_MINUTO = '100000';
process.env.THROTTLE_AUTH_POR_MINUTO = '100000';
process.env.THROTTLE_VERIFICACION_POR_MINUTO = '100000';
