import { createHash, randomBytes } from 'node:crypto';
import { SCOPES_SOLICITADOS } from '../providers/google-calendar.client';

/**
 * Material efímero del flujo OAuth (anexo §4.1):
 * - `state`: 32+ bytes aleatorios en base64url; en base solo queda sha256.
 * - `code_verifier` PKCE: 64 bytes aleatorios base64url (dentro del rango
 *   43-128 chars del RFC 7636) con challenge `S256`.
 * - `google_event_id`: 160 bits en base32hex minúsculo (a-v, 0-9) — 32 chars,
 *   dentro de la longitud exigida por Google y sin datos legibles del paciente
 *   ni UUID interno (§9.2).
 */

const ALFABETO_BASE32HEX = '0123456789abcdefghijklmnopqrstuv';

export function sha256Hex(valor: string): string {
  return createHash('sha256').update(valor, 'utf8').digest('hex');
}

export function generarState(): string {
  return randomBytes(32).toString('base64url');
}

export function generarCodeVerifier(): string {
  return randomBytes(64).toString('base64url');
}

/** code_challenge = base64url(sha256(verifier)), método S256 del RFC 7636. */
export function codeChallengeS256(codeVerifier: string): string {
  return createHash('sha256').update(codeVerifier, 'ascii').digest('base64url');
}

/** Id opaco del evento espejo: 160 bits en base32hex, 32 caracteres. */
export function generarEventoId(): string {
  const bytes = randomBytes(20);
  let acumulado = 0n;
  for (const byte of bytes) acumulado = (acumulado << 8n) | BigInt(byte);
  let id = '';
  for (let i = 0; i < 32; i += 1) {
    id = ALFABETO_BASE32HEX[Number(acumulado & 0x1fn)] + id;
    acumulado >>= 5n;
  }
  return id;
}

/**
 * URL de autorización de Google con todos los parámetros del anexo §4.1.7:
 * response_type=code, client_id, redirect_uri exacto, scopes separados por
 * espacio, access_type=offline, prompt=consent (refresh_token también en
 * reconexiones), include_granted_scopes=false, state y code_challenge S256.
 */
export function urlAutorizacionGoogle(e: {
  clientId: string;
  redirectUri: string;
  state: string;
  codeVerifier: string;
}): string {
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('client_id', e.clientId);
  url.searchParams.set('redirect_uri', e.redirectUri);
  url.searchParams.set('scope', SCOPES_SOLICITADOS.join(' '));
  url.searchParams.set('access_type', 'offline');
  url.searchParams.set('prompt', 'consent');
  url.searchParams.set('include_granted_scopes', 'false');
  url.searchParams.set('state', e.state);
  url.searchParams.set('code_challenge', codeChallengeS256(e.codeVerifier));
  url.searchParams.set('code_challenge_method', 'S256');
  return url.toString();
}
