import { AuthDriver } from './auth-driver';
import { firmarJwtHs256, verificarJwtHs256 } from './jwt-hs256';

/** Duración del token propio: 8 horas, igual que el dev. */
export const DURACION_TOKEN_PROPIO_SEGUNDOS = 8 * 3600;

/**
 * Driver de autenticación propia: JWT HS256 firmado y verificado por la
 * aplicación con AUTH_JWT_SECRET. Es el driver del ingreso con identificador
 * y contraseña (username, DNI o correo) y el único admitido en producción
 * mientras Supabase Auth siga siendo un stub. No tiene usuarios ficticios:
 * la única vía de emisión es `POST /v1/auth/ingreso` con contraseña válida.
 */
export class PropioAuthDriver implements AuthDriver {
  readonly nombre = 'propio' as const;
  constructor(private readonly secreto: string) {
    if (secreto.length < 32) throw new Error('AUTH_JWT_SECRET inválida');
  }
  readonly duracionSegundos = DURACION_TOKEN_PROPIO_SEGUNDOS;
  firmar(userId: string) {
    return firmarJwtHs256(this.secreto, userId, 'propio', DURACION_TOKEN_PROPIO_SEGUNDOS);
  }
  async verificar(token: string) {
    return verificarJwtHs256(this.secreto, token, 'propio');
  }
}
