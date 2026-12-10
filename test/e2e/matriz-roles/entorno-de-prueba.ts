/**
 * Límites altos de throttler para los tests e2e de la matriz (cientos de requests).
 * IMPORTANTE: @nestjs/config captura process.env al evaluar el módulo (import
 * time), no al compilar la app de prueba: por eso estas asignaciones van en un
 * módulo que se importa primero que todo lo demás en el spec.
 */
process.env.THROTTLE_GLOBAL_POR_MINUTO = '1000000';
process.env.THROTTLE_PUBLICO_POR_MINUTO = '1000000';
process.env.THROTTLE_AUTH_POR_MINUTO = '1000000';
process.env.THROTTLE_VERIFICACION_POR_MINUTO = '1000000';
