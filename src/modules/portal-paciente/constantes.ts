/**
 * Constantes del portal del paciente (etapa 2, HU-2.15 a HU-2.19).
 * Los intervalos del stream SSE admiten override por entorno para que los
 * tests no esperen minutos: en producción valen los defaults del RN.
 */

function enteroEnv(clave: string, defecto: number, minimo: number): number {
  const crudo = process.env[clave];
  const valor = crudo === undefined ? Number.NaN : Number(crudo);
  return Number.isInteger(valor) && valor >= minimo ? valor : defecto;
}

/** Vida del código OTP (RN-2.28): 10 minutos. */
export const OTP_DURACION_MS = 10 * 60 * 1000;

/** Intentos máximos de validación antes de invalidar el código (RN-2.28). */
export const OTP_MAX_INTENTOS = 5;

/** Vida del token de portal emitido tras validar el OTP (RN-2.28): 30 minutos. */
export const TOKEN_PORTAL_DURACION_SEGUNDOS = 30 * 60;

/** Ventana de consulta/reserva (RN-2.2): hoy + 15 días en la zona del tenant. */
export const VENTANA_DIAS = 15;

/** Sondeo de disponibilidad del stream SSE (RN-2.30): ~5 s por conexión. */
export const INTERVALO_SONDA_MS = enteroEnv('PORTAL_SSE_SONDA_MS', 5000, 50);

/** Comentario heartbeat del stream SSE para mantener viva la conexión (~30 s). */
export const INTERVALO_LATIDO_MS = enteroEnv('PORTAL_SSE_LATIDO_MS', 30000, 50);
