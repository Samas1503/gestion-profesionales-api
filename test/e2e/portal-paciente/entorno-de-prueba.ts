/**
 * Límites altos de throttler para los tests e2e + intervalos cortos del SSE.
 * IMPORTANTE: @nestjs/config captura process.env al evaluar el módulo (import
 * time): por eso estas asignaciones van en un módulo que se importa primero.
 */
process.env.THROTTLE_GLOBAL_POR_MINUTO = '100000';
process.env.THROTTLE_PUBLICO_POR_MINUTO = '100000';
process.env.THROTTLE_AUTH_POR_MINUTO = '100000';
process.env.THROTTLE_VERIFICACION_POR_MINUTO = '100000';
process.env.THROTTLE_RESERVA_POR_MINUTO = '100000';
process.env.THROTTLE_WEBHOOK_POR_MINUTO = '100000';

// Secreto conocido del token de portal: los tests firman tokens de otros
// tenants/vencidos sin pasar por el OTP.
process.env.PORTAL_TOKEN_SECRET = 'test-portal-token-secret-ficticio';

// Sondeo y heartbeat acelerados para no esperar segundos reales.
process.env.PORTAL_SSE_SONDA_MS = '150';
process.env.PORTAL_SSE_LATIDO_MS = '400';
