import { createHash } from 'node:crypto';
import {
  codeChallengeS256,
  generarCodeVerifier,
  generarEventoId,
  generarState,
  sha256Hex,
  urlAutorizacionGoogle,
} from '../../../src/modules/integracion-calendario/services/pkce';
import { SCOPES_SOLICITADOS } from '../../../src/modules/integracion-calendario/providers/google-calendar.client';

/**
 * Unit §14: state, PKCE S256, id opaco del evento y URL de autorización.
 */

describe('PKCE y state OAuth', () => {
  it('state: al menos 32 bytes aleatorios en base64url, nunca predecible', () => {
    const a = generarState();
    const b = generarState();
    expect(a).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(a.length).toBeGreaterThanOrEqual(43); // 32 bytes → 43 chars base64url
    expect(a).not.toBe(b);
  });

  it('code_verifier: aleatorio dentro del rango 43-128 del RFC 7636', () => {
    const verifier = generarCodeVerifier();
    expect(verifier.length).toBeGreaterThanOrEqual(43);
    expect(verifier.length).toBeLessThanOrEqual(128);
    expect(verifier).toMatch(/^[A-Za-z0-9_-]+$/);
  });

  it('code_challenge = base64url(sha256(verifier)), método S256', () => {
    const verifier = generarCodeVerifier();
    const esperado = createHash('sha256').update(verifier, 'ascii').digest('base64url');
    expect(codeChallengeS256(verifier)).toBe(esperado);
    // El challenge jamás expone el verifier.
    expect(codeChallengeS256(verifier)).not.toContain(verifier);
  });

  it('sha256 del state: lo único persistible', () => {
    const state = generarState();
    expect(sha256Hex(state)).toMatch(/^[0-9a-f]{64}$/);
    expect(sha256Hex(state)).not.toContain(state);
  });
});

describe('id opaco del evento espejo (§9.2)', () => {
  it('32 caracteres en base32hex minúsculo (a-v, 0-9), ≥128 bits', () => {
    const id = generarEventoId();
    expect(id).toMatch(/^[0-9a-v]{32}$/);
    expect(generarEventoId()).not.toBe(id);
  });
});

describe('URL de autorización (§4.1.7)', () => {
  it('incluye todos los parámetros requeridos y no incluye secretos', () => {
    const url = new URL(
      urlAutorizacionGoogle({
        clientId: 'cliente-de-prueba',
        redirectUri: 'https://api.ejemplo.test/v1/agenda/calendario/google/callback',
        state: 'state-de-prueba',
        codeVerifier: 'verifier-de-prueba',
      }),
    );
    expect(url.origin + url.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth');
    const p = url.searchParams;
    expect(p.get('response_type')).toBe('code');
    expect(p.get('client_id')).toBe('cliente-de-prueba');
    expect(p.get('redirect_uri')).toBe(
      'https://api.ejemplo.test/v1/agenda/calendario/google/callback',
    );
    expect(p.get('scope')).toBe(SCOPES_SOLICITADOS.join(' '));
    expect(p.get('scope')).toContain('https://www.googleapis.com/auth/calendar.app.created');
    expect(p.get('scope')).toContain('openid');
    expect(p.get('scope')).toContain('email');
    expect(p.get('scope')).not.toContain('profile');
    expect(p.get('access_type')).toBe('offline');
    expect(p.get('prompt')).toBe('consent');
    expect(p.get('include_granted_scopes')).toBe('false');
    expect(p.get('state')).toBe('state-de-prueba');
    expect(p.get('code_challenge')).toBe(codeChallengeS256('verifier-de-prueba'));
    expect(p.get('code_challenge_method')).toBe('S256');
    // El verifier nunca viaja en la URL.
    expect(url.toString()).not.toContain('verifier-de-prueba');
    expect(url.toString()).not.toContain('secret');
  });
});
