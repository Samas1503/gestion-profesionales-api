/**
 * Límites altos de throttler para los e2e de turnos (las suites hacen muchas
 * reservas y consultas en el mismo minuto). @nestjs/config captura process.env
 * al evaluar AppModule (import time): por eso este módulo se importa PRIMERO
 * en cada spec, antes que cualquier helper que arrastre la app.
 */
process.env.THROTTLE_GLOBAL_POR_MINUTO = '1000000';
process.env.THROTTLE_PUBLICO_POR_MINUTO = '1000000';
process.env.THROTTLE_AUTH_POR_MINUTO = '1000000';
process.env.THROTTLE_VERIFICACION_POR_MINUTO = '1000000';
process.env.THROTTLE_RESERVA_POR_MINUTO = '1000000';
process.env.THROTTLE_WEBHOOK_POR_MINUTO = '1000000';
