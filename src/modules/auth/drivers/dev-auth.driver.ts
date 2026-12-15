import { AuthDriver } from './auth-driver';
import { firmarJwtHs256, verificarJwtHs256 } from './jwt-hs256';

/** Duración del token dev: 8 horas (D6). */
export const DURACION_TOKEN_DEV_SEGUNDOS = 8 * 3600;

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
  readonly duracionSegundos = DURACION_TOKEN_DEV_SEGUNDOS;
  firmar(userId: string) {
    return firmarJwtHs256(this.secreto, userId, 'dev', DURACION_TOKEN_DEV_SEGUNDOS);
  }
  async verificar(token: string) {
    return verificarJwtHs256(this.secreto, token, 'dev');
  }
}
