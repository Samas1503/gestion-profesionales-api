import { createHmac, timingSafeEqual } from 'node:crypto';
import { AuthDriver } from './auth-driver';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
/** Tolerancia de reloj para `iat` futuro, en segundos (RN-0.7). */
const TOLERANCIA_RELOJ_SEGUNDOS = 30;
/** Duración del token dev: 8 horas (D6). */
export const DURACION_TOKEN_DEV_SEGUNDOS = 8 * 3600;

export type ClaimsDev = {
  email?: string;
  emailVerificado?: boolean;
  proveedorExterno?: string;
};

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

export class DevAuthDriver implements AuthDriver {
  readonly nombre = 'dev' as const;
  constructor(
    private readonly secreto: string,
    nodeEnv: string,
  ) {
    if (nodeEnv === 'production')
      throw new Error('AUTH_DRIVER=dev no está permitido en producción');
    if (secreto.length < 32) throw new Error('DEV_AUTH_SECRET inválida');
  }
  private firma(x: string) {
    return createHmac('sha256', this.secreto).update(x).digest('base64url');
  }
  firmar(userId: string, claims: ClaimsDev = {}) {
    const iat = Math.floor(Date.now() / 1000),
      exp = iat + DURACION_TOKEN_DEV_SEGUNDOS,
      c = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({
        sub: userId,
        iat,
        exp,
        iss: 'dev',
        ...(claims.email !== undefined ? { email: claims.email } : {}),
        ...(claims.emailVerificado !== undefined ? { email_verified: claims.emailVerificado } : {}),
        ...(claims.proveedorExterno !== undefined ? { provider: claims.proveedorExterno } : {}),
      })}`;
    return `${c}.${this.firma(c)}`;
  }
  async verificar(token: string) {
    const [a, p, f, extra] = token.split('.');
    if (!a || !p || !f || extra !== undefined) throw new Error('token inválido');
    const h = parsearJson(a) as { alg?: string; typ?: string };
    // Algoritmo fijo: ningún otro `alg` se acepta, aunque la firma sea válida.
    if (h.alg !== 'HS256' || h.typ !== 'JWT') throw new Error('token inválido');
    const c = `${a}.${p}`,
      esperada = this.firma(c);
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
      x.iss !== 'dev' ||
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
}
