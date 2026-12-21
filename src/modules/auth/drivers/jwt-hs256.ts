/**
 * Núcleo compartido de los drivers de token propios (dev y propio): JWT
 * HS256 con algoritmo fijo, comparación en tiempo constante, vencimiento,
 * tolerancia de reloj para `iat` futuro y `sub` uuid. Ningún otro `alg` se
 * acepta aunque la firma sea válida.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
/** Tolerancia de reloj para `iat` futuro, en segundos (RN-0.7). */
const TOLERANCIA_RELOJ_SEGUNDOS = 30;

function b64(x: object) {
  return Buffer.from(JSON.stringify(x)).toString('base64url');
}

function parsearJson(segmento: string): unknown {
  try {
    return JSON.parse(Buffer.from(segmento, 'base64url').toString());
  } catch {
    throw new Error('token inválido');
  }
}

function firma(secreto: string, x: string) {
  return createHmac('sha256', secreto).update(x).digest('base64url');
}

/** Claims opcionales transportados por el token (identidad federada en dev). */
export type ClaimsJwt = {
  email?: string;
  emailVerificado?: boolean;
  proveedorExterno?: string;
};

export function firmarJwtHs256(
  secreto: string,
  userId: string,
  issuer: string,
  duracionSegundos: number,
  claims: ClaimsJwt = {},
): string {
  const iat = Math.floor(Date.now() / 1000),
    exp = iat + duracionSegundos,
    c = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({
      sub: userId,
      iat,
      exp,
      iss: issuer,
      ...(claims.email !== undefined ? { email: claims.email } : {}),
      ...(claims.emailVerificado !== undefined ? { email_verified: claims.emailVerificado } : {}),
      ...(claims.proveedorExterno !== undefined ? { provider: claims.proveedorExterno } : {}),
    })}`;
  return `${c}.${firma(secreto, c)}`;
}

export async function verificarJwtHs256(
  secreto: string,
  token: string,
  issuer: string,
): Promise<{
  userId: string;
  email?: string;
  emailVerificado?: boolean;
  proveedorExterno?: string;
}> {
  const [a, p, f, extra] = token.split('.');
  if (!a || !p || !f || extra !== undefined) throw new Error('token inválido');
  const h = parsearJson(a) as { alg?: string; typ?: string };
  if (h.alg !== 'HS256' || h.typ !== 'JWT') throw new Error('token inválido');
  const c = `${a}.${p}`,
    esperada = firma(secreto, c);
  if (f.length !== esperada.length || !timingSafeEqual(Buffer.from(f), Buffer.from(esperada)))
    throw new Error('token inválido');
  const x = parsearJson(p) as {
    sub?: unknown;
    exp?: unknown;
    iat?: unknown;
    iss?: unknown;
    email?: unknown;
    email_verified?: unknown;
    provider?: unknown;
  };
  const ahora = Math.floor(Date.now() / 1000);
  if (
    x.iss !== issuer ||
    typeof x.exp !== 'number' ||
    !Number.isFinite(x.exp) ||
    x.exp <= ahora ||
    (typeof x.iat === 'number' && x.iat > ahora + TOLERANCIA_RELOJ_SEGUNDOS) ||
    typeof x.sub !== 'string' ||
    !uuid.test(x.sub)
  )
    throw new Error('token inválido');
  return {
    userId: x.sub,
    ...(typeof x.email === 'string' ? { email: x.email } : {}),
    ...(typeof x.email_verified === 'boolean' ? { emailVerificado: x.email_verified } : {}),
    ...(typeof x.provider === 'string' ? { proveedorExterno: x.provider } : {}),
  };
}
