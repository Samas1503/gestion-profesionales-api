import {
  GoogleCalendarHttpClient,
  TIMEOUT_GOOGLE_MS,
} from '../../../src/modules/integracion-calendario/providers/google-calendar-http.client';
import { ErrorGoogle } from '../../../src/modules/integracion-calendario/providers/google-calendar.client';

/**
 * Unit §14: clasificación de errores del cliente HTTP de Google (§9.3),
 * timeout de 5 s (§9.3.4), Retry-After y token de revocación solo en cuerpo.
 */

function respuesta(status: number, cuerpo?: unknown, headers?: Record<string, string>): Response {
  return new Response(cuerpo === undefined ? null : JSON.stringify(cuerpo), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });
}

function fetchMockeado(impl: (url: string, init?: RequestInit) => Promise<Response>) {
  const mock = jest.fn(impl);
  jest.spyOn(globalThis, 'fetch').mockImplementation(mock as typeof fetch);
  return mock;
}

const ARG_TOKEN = {
  refreshToken: 'refresh-de-prueba',
  clientId: 'cid',
  clientSecret: 'csecret',
};

describe('GoogleCalendarHttpClient', () => {
  let cliente: GoogleCalendarHttpClient;
  let fetchMock: jest.Mock;

  beforeEach(() => {
    cliente = new GoogleCalendarHttpClient();
  });
  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('clasificación de errores (§9.3)', () => {
    it('429 → reintentable y traslada Retry-After en ms', async () => {
      fetchMock = fetchMockeado(async () => respuesta(429, {}, { 'retry-after': '7' }));
      try {
        await cliente.renovarAccessToken(ARG_TOKEN);
        fail('debió lanzar');
      } catch (e) {
        const g = e as ErrorGoogle;
        expect(g).toBeInstanceOf(ErrorGoogle);
        expect(g.opciones.reintentable).toBe(true);
        expect(g.opciones.retryAfterMs).toBe(7000);
      }
    });

    it('5xx → reintentable', async () => {
      fetchMock = fetchMockeado(async () => respuesta(503));
      await expect(
        cliente.actualizarEvento('at', 'cal', 'ev', {
          summary: 'Turno',
          start: { dateTime: 'x', timeZone: 'z' },
          end: { dateTime: 'y', timeZone: 'z' },
          visibility: 'private',
          reminders: { useDefault: true },
        }),
      ).rejects.toMatchObject({ opciones: { reintentable: true } });
    });

    it('404 → noEncontrado', async () => {
      fetchMock = fetchMockeado(async () =>
        respuesta(404, { error: { errors: [{ reason: 'notFound' }] } }),
      );
      await expect(cliente.obtenerCalendario('at', 'cal')).rejects.toMatchObject({
        opciones: { noEncontrado: true, reintentable: false },
      });
    });

    it('409 → conflicto (señal idempotente de creación)', async () => {
      fetchMock = fetchMockeado(async () => respuesta(409));
      await expect(
        cliente.insertarEvento('at', 'cal', {
          id: 'ev',
          summary: 'Turno',
          start: { dateTime: 'x', timeZone: 'z' },
          end: { dateTime: 'y', timeZone: 'z' },
          visibility: 'private',
          reminders: { useDefault: true },
        }),
      ).rejects.toMatchObject({ opciones: { conflicto: true } });
    });

    it('401/403 sin cuota → definitivoAcceso (revocación o scopes)', async () => {
      fetchMock = fetchMockeado(async () => respuesta(401));
      await expect(cliente.obtenerCalendario('at', 'cal')).rejects.toMatchObject({
        opciones: { definitivoAcceso: true, reintentable: false },
      });
      fetchMock = fetchMockeado(async () =>
        respuesta(403, { error: { errors: [{ reason: 'insufficientPermissions' }] } }),
      );
      await expect(cliente.obtenerCalendario('at', 'cal')).rejects.toMatchObject({
        codigo: 'GOOGLE_SCOPES',
        opciones: { definitivoAcceso: true },
      });
    });

    it('403 por cuota/rate limit → reintentable', async () => {
      fetchMock = fetchMockeado(async () =>
        respuesta(403, { error: { errors: [{ reason: 'userRateLimitExceeded' }] } }),
      );
      await expect(cliente.obtenerCalendario('at', 'cal')).rejects.toMatchObject({
        opciones: { reintentable: true },
      });
    });

    it('invalid_grant en el endpoint de token → invalidGrant, no reintenta', async () => {
      fetchMock = fetchMockeado(async () =>
        respuesta(400, { error: 'invalid_grant', error_description: 'Token has been revoked' }),
      );
      try {
        await cliente.renovarAccessToken(ARG_TOKEN);
        fail('debió lanzar');
      } catch (e) {
        const g = e as ErrorGoogle;
        expect(g.codigo).toBe('GOOGLE_INVALID_GRANT');
        expect(g.opciones.invalidGrant).toBe(true);
        expect(g.opciones.reintentable).toBe(false);
      }
    });

    it('timeout o error de red → reintentable', async () => {
      fetchMock = fetchMockeado(async () => {
        const e = new Error('aborted');
        e.name = 'AbortError';
        throw e;
      });
      await expect(cliente.obtenerCalendario('at', 'cal')).rejects.toMatchObject({
        codigo: 'GOOGLE_TIMEOUT',
        opciones: { reintentable: true },
      });
      fetchMock = fetchMockeado(async () => {
        throw new TypeError('fetch failed');
      });
      await expect(cliente.obtenerCalendario('at', 'cal')).rejects.toMatchObject({
        codigo: 'GOOGLE_RED',
        opciones: { reintentable: true },
      });
    });
  });

  describe('contrato de las llamadas', () => {
    it('el timeout configurado es de 5 segundos (§9.3.4)', () => {
      expect(TIMEOUT_GOOGLE_MS).toBe(5_000);
    });

    it('renovarAccessToken envía formulario con refresh_token y sin URL con secretos', async () => {
      fetchMock = fetchMockeado(async () =>
        respuesta(200, { access_token: 'at-nuevo', expires_in: 3600 }),
      );
      const tokens = await cliente.renovarAccessToken(ARG_TOKEN);
      expect(tokens.accessToken).toBe('at-nuevo');
      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toBe('https://oauth2.googleapis.com/token');
      const cuerpo = new URLSearchParams(String(init?.body));
      expect(cuerpo.get('grant_type')).toBe('refresh_token');
      expect(cuerpo.get('refresh_token')).toBe('refresh-de-prueba');
      expect(cuerpo.get('client_secret')).toBe('csecret');
      expect(url).not.toContain('refresh-de-prueba');
    });

    it('intercambiarCodigo envía code_verifier PKCE y grant_type authorization_code', async () => {
      fetchMock = fetchMockeado(async () =>
        respuesta(200, { access_token: 'at', refresh_token: 'rt', scope: 'openid email x' }),
      );
      const tokens = await cliente.intercambiarCodigo({
        code: 'codigo',
        codeVerifier: 'verifier',
        redirectUri: 'https://api.test/cb',
        clientId: 'cid',
        clientSecret: 'sec',
      });
      const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      const cuerpo = new URLSearchParams(String(init?.body));
      expect(cuerpo.get('grant_type')).toBe('authorization_code');
      expect(cuerpo.get('code_verifier')).toBe('verifier');
      expect(cuerpo.get('redirect_uri')).toBe('https://api.test/cb');
      expect(tokens.refreshToken).toBe('rt');
    });

    it('revocarToken envía el token solo en el cuerpo del formulario', async () => {
      fetchMock = fetchMockeado(async () => respuesta(200));
      await cliente.revocarToken('token-a-revocar');
      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toBe('https://oauth2.googleapis.com/revoke');
      expect(url).not.toContain('token-a-revocar');
      const cuerpo = new URLSearchParams(String(init?.body));
      expect(cuerpo.get('token')).toBe('token-a-revocar');
    });

    it('revocarToken con invalid_token cuenta como éxito idempotente (§4.4.3)', async () => {
      fetchMock = fetchMockeado(async () => respuesta(400, { error: 'invalid_token' }));
      await expect(cliente.revocarToken('x')).resolves.toBeUndefined();
    });

    it('crearCalendario devuelve el id del calendario creado', async () => {
      fetchMock = fetchMockeado(async () => respuesta(200, { id: 'cal-nuevo' }));
      await expect(cliente.crearCalendario('at', 'Turnos del Colegio')).resolves.toBe('cal-nuevo');
      const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(JSON.parse(String(init?.body))).toEqual({ summary: 'Turnos del Colegio' });
    });
  });
});
