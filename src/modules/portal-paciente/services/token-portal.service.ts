import { Injectable } from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { ConfiguracionService } from '../../../config/configuracion.service';
import { TOKEN_PORTAL_DURACION_SEGUNDOS } from '../constantes';
import { SesionPortal } from '../entities/portal-paciente.entity';

const EMISOR = 'portal-paciente';
const TOLERANCIA_RELOJ_SEGUNDOS = 30;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function b64(valor: object): string {
  return Buffer.from(JSON.stringify(valor)).toString('base64url');
}

function firma(secreto: string, contenido: string): string {
  return createHmac('sha256', secreto).update(contenido).digest('base64url');
}

function parsearJson(b64url: string): Record<string, unknown> {
  const bruto = Buffer.from(b64url, 'base64url').toString('utf8');
  const valor = JSON.parse(bruto) as unknown;
  if (typeof valor !== 'object' || valor === null || Array.isArray(valor)) {
    throw new Error('token inválido');
  }
  return valor as Record<string, unknown>;
}

/**
 * Firma un token compacto `b64(header).b64(payload).hmac` para el portal del
 * paciente. Es un formato propio (independiente de la sesión de usuario del
 * API), con `iss` discriminador y `exp`/`iat` numéricos. Exportado puro para
 * los tests.
 */
export function firmarTokenPortal(
  secreto: string,
  claims: SesionPortal,
  duracionSegundos: number = TOKEN_PORTAL_DURACION_SEGUNDOS,
  ahoraMs: number = Date.now(),
): { token: string; expiraEn: string } {
  const iat = Math.floor(ahoraMs / 1000);
  const exp = iat + duracionSegundos;
  const contenido = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({
    iss: EMISOR,
    tid: claims.tenantId,
    dt: claims.documentoTipo,
    dn: claims.documentoNumero,
    iat,
    exp,
  })}`;
  return {
    token: `${contenido}.${firma(secreto, contenido)}`,
    expiraEn: new Date(exp * 1000).toISOString(),
  };
}

/**
 * Verifica firma (timingSafeEqual), emisor, exp/iat y forma de los claims.
 * Devuelve la sesión de portal o lanza Error('token inválido') — el caller la
 * traduce al error uniforme NO_AUTENTICADO.
 */
export function verificarTokenPortal(secreto: string, token: string): SesionPortal {
  const partes = token.split('.');
  if (partes.length !== 3) throw new Error('token inválido');
  const [cabeceraB64, payloadB64, firmaB64] = partes;

  const cabecera = parsearJson(cabeceraB64);
  if (cabecera.alg !== 'HS256' || cabecera.typ !== 'JWT') throw new Error('token inválido');

  const esperada = firma(secreto, `${cabeceraB64}.${payloadB64}`);
  const bufferRecibida = Buffer.from(firmaB64);
  const bufferEsperada = Buffer.from(esperada);
  if (
    bufferRecibida.length !== bufferEsperada.length ||
    !timingSafeEqual(bufferRecibida, bufferEsperada)
  ) {
    throw new Error('token inválido');
  }

  const payload = parsearJson(payloadB64);
  const ahora = Math.floor(Date.now() / 1000);
  if (
    payload.iss !== EMISOR ||
    typeof payload.exp !== 'number' ||
    !Number.isFinite(payload.exp) ||
    payload.exp <= ahora ||
    (typeof payload.iat === 'number' && payload.iat > ahora + TOLERANCIA_RELOJ_SEGUNDOS) ||
    typeof payload.tid !== 'string' ||
    !UUID.test(payload.tid) ||
    typeof payload.dt !== 'string' ||
    payload.dt.length === 0 ||
    typeof payload.dn !== 'string' ||
    payload.dn.length === 0
  ) {
    throw new Error('token inválido');
  }
  return {
    tenantId: payload.tid,
    documentoTipo: payload.dt,
    documentoNumero: payload.dn,
  };
}

/** Acceso DI al firmado/verificación con el secreto de configuración (RN-2.28). */
@Injectable()
export class TokenPortalService {
  constructor(private readonly config: ConfiguracionService) {}

  firmar(claims: SesionPortal): { token: string; expiraEn: string } {
    return firmarTokenPortal(this.config.obtener().portalTokenSecret, claims);
  }

  verificar(token: string): SesionPortal {
    return verificarTokenPortal(this.config.obtener().portalTokenSecret, token);
  }
}
