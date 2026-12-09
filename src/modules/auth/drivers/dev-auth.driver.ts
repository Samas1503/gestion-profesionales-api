import { createHmac, timingSafeEqual } from 'node:crypto';
import { AuthDriver } from './auth-driver';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function b64(x: object) {
  return Buffer.from(JSON.stringify(x)).toString('base64url');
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
  firmar(userId: string) {
    const iat = Math.floor(Date.now() / 1000),
      exp = iat + 8 * 3600,
      c = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: userId, iat, exp, iss: 'dev' })}`;
    return `${c}.${this.firma(c)}`;
  }
  async verificar(token: string) {
    const [a, p, f, extra] = token.split('.');
    if (!a || !p || !f || extra !== undefined) throw new Error('token inválido');
    const h = JSON.parse(Buffer.from(a, 'base64url').toString()) as { alg?: string; typ?: string };
    if (h.alg !== 'HS256' || h.typ !== 'JWT') throw new Error('token inválido');
    const c = `${a}.${p}`,
      esperada = this.firma(c);
    if (f.length !== esperada.length || !timingSafeEqual(Buffer.from(f), Buffer.from(esperada)))
      throw new Error('token inválido');
    const x = JSON.parse(Buffer.from(p, 'base64url').toString()) as {
      sub?: string;
      exp?: number;
      iss?: string;
    };
    if (
      x.iss !== 'dev' ||
      !x.exp ||
      x.exp <= Math.floor(Date.now() / 1000) ||
      !x.sub ||
      !uuid.test(x.sub)
    )
      throw new Error('token inválido');
    return { userId: x.sub };
  }
}
