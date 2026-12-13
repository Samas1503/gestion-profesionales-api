import { Injectable, Logger } from '@nestjs/common';
import {
  ErrorGoogle,
  EventoEspejo,
  GoogleCalendarClient,
  IdentidadCuentaGoogle,
  TokensGoogle,
} from './google-calendar.client';

const URL_TOKEN = 'https://oauth2.googleapis.com/token';
const URL_REVOKE = 'https://oauth2.googleapis.com/revoke';
const URL_USERINFO = 'https://openidconnect.googleapis.com/v1/userinfo';
const BASE_CALENDAR = 'https://www.googleapis.com/calendar/v3';

/** Timeout inicial de cada llamada a Google (anexo §9.3.4). */
export const TIMEOUT_GOOGLE_MS = 5_000;

type ErrorOAuthJson = { error?: string; error_description?: string };
type ErrorCalendarJson = {
  error?: { errors?: { reason?: string }[]; code?: number; message?: string };
};

/** Razones 403 que son cuota/ritmo, no falta de scopes (reintentables). */
const RAZONES_CUOTA = new Set([
  'rateLimitExceeded',
  'userRateLimitExceeded',
  'quotaExceeded',
  'calendarUsageLimitsExceeded',
  'dailyLimitExceeded',
]);

/**
 * Implementación HTTP del cliente de Google con el `fetch` global de Node,
 * timeout de 5 s por llamada y errores clasificados para el outbox.
 *
 * Privacidad (anexo §6, §12): jamás se loguean URLs OAuth completas, cuerpos
 * del proveedor ni tokens. Los cuerpos de error se leen solo para extraer el
 * `error`/`reason` clasificador y nunca viajan al log ni a ultimo_error_codigo.
 */
@Injectable()
export class GoogleCalendarHttpClient implements GoogleCalendarClient {
  private readonly logger = new Logger(GoogleCalendarHttpClient.name);

  // ── OAuth ──────────────────────────────────────────────────────────────

  async intercambiarCodigo(e: {
    code: string;
    codeVerifier: string;
    redirectUri: string;
    clientId: string;
    clientSecret: string;
  }): Promise<TokensGoogle> {
    const form = new URLSearchParams({
      client_id: e.clientId,
      client_secret: e.clientSecret,
      code: e.code,
      code_verifier: e.codeVerifier,
      grant_type: 'authorization_code',
      redirect_uri: e.redirectUri,
    });
    const datos = await this.postFormulario(URL_TOKEN, form);
    return this.mapearTokens(datos);
  }

  async renovarAccessToken(e: {
    refreshToken: string;
    clientId: string;
    clientSecret: string;
  }): Promise<TokensGoogle> {
    const form = new URLSearchParams({
      client_id: e.clientId,
      client_secret: e.clientSecret,
      refresh_token: e.refreshToken,
      grant_type: 'refresh_token',
    });
    const datos = await this.postFormulario(URL_TOKEN, form);
    return this.mapearTokens(datos);
  }

  async revocarToken(token: string): Promise<void> {
    const form = new URLSearchParams({ token });
    const respuesta = await this.fetchConTimeout(URL_REVOKE, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form.toString(),
    });
    if (respuesta.ok) return;
    // Un token ya inválido confirma la revocación (RFC 7009, anexo §4.4.3).
    const cuerpo = await this.leerJsonSeguro<ErrorOAuthJson>(respuesta);
    if (respuesta.status === 400 && cuerpo?.error === 'invalid_token') return;
    throw this.clasificar(respuesta.status, cuerpo?.error ?? cuerpo?.error_description, {
      retryAfter: respuesta.headers.get('retry-after'),
      esTokenEndpoint: true,
    });
  }

  async obtenerUserInfo(accessToken: string): Promise<IdentidadCuentaGoogle> {
    const respuesta = await this.fetchConTimeout(URL_USERINFO, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!respuesta.ok) {
      const cuerpo = await this.leerJsonSeguro<ErrorOAuthJson>(respuesta);
      throw this.clasificar(respuesta.status, cuerpo?.error, {
        retryAfter: respuesta.headers.get('retry-after'),
      });
    }
    const datos = (await respuesta.json().catch(() => null)) as {
      sub?: string;
      email?: string;
    } | null;
    return {
      sub: typeof datos?.sub === 'string' ? datos.sub : null,
      email: typeof datos?.email === 'string' ? datos.email : null,
    };
  }

  // ── Calendar API ────────────────────────────────────────────────────────

  async obtenerCalendario(accessToken: string, calendarId: string): Promise<void> {
    const respuesta = await this.fetchConTimeout(
      `${BASE_CALENDAR}/calendars/${encodeURIComponent(calendarId)}`,
      { headers: { Authorization: `Bearer ${accessToken}` } },
    );
    await this.asegurarOk(respuesta);
  }

  async crearCalendario(accessToken: string, summary: string): Promise<string> {
    const respuesta = await this.fetchConTimeout(`${BASE_CALENDAR}/calendars`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ summary }),
    });
    await this.asegurarOk(respuesta);
    const datos = (await respuesta.json().catch(() => null)) as { id?: string } | null;
    if (!datos?.id) {
      throw new ErrorGoogle('Calendar devolvió una respuesta sin id', 'GOOGLE_RESPUESTA', {
        reintentable: false,
      });
    }
    return datos.id;
  }

  async insertarEvento(
    accessToken: string,
    calendarId: string,
    evento: EventoEspejo & { id: string },
  ): Promise<void> {
    const respuesta = await this.fetchConTimeout(
      `${BASE_CALENDAR}/calendars/${encodeURIComponent(calendarId)}/events`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(evento),
      },
    );
    await this.asegurarOk(respuesta);
  }

  async actualizarEvento(
    accessToken: string,
    calendarId: string,
    eventoId: string,
    evento: EventoEspejo,
  ): Promise<void> {
    const respuesta = await this.fetchConTimeout(
      `${BASE_CALENDAR}/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventoId)}`,
      {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ id: eventoId, ...evento }),
      },
    );
    await this.asegurarOk(respuesta);
  }

  async borrarEvento(accessToken: string, calendarId: string, eventoId: string): Promise<void> {
    const respuesta = await this.fetchConTimeout(
      `${BASE_CALENDAR}/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventoId)}`,
      { method: 'DELETE', headers: { Authorization: `Bearer ${accessToken}` } },
    );
    await this.asegurarOk(respuesta);
  }

  // ── Internos ────────────────────────────────────────────────────────────

  private async postFormulario(
    url: string,
    form: URLSearchParams,
  ): Promise<Record<string, unknown>> {
    const respuesta = await this.fetchConTimeout(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form.toString(),
    });
    if (!respuesta.ok) {
      const cuerpo = await this.leerJsonSeguro<ErrorOAuthJson>(respuesta);
      throw this.clasificar(respuesta.status, cuerpo?.error, {
        retryAfter: respuesta.headers.get('retry-after'),
        esTokenEndpoint: true,
      });
    }
    return ((await respuesta.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  }

  private mapearTokens(datos: Record<string, unknown>): TokensGoogle {
    const accessToken = typeof datos['access_token'] === 'string' ? datos['access_token'] : null;
    if (!accessToken) {
      throw new ErrorGoogle('El endpoint de token respondió sin access_token', 'GOOGLE_RESPUESTA', {
        reintentable: false,
      });
    }
    return {
      accessToken,
      refreshToken: typeof datos['refresh_token'] === 'string' ? datos['refresh_token'] : undefined,
      expiresInSeg: typeof datos['expires_in'] === 'number' ? datos['expires_in'] : undefined,
      scope: typeof datos['scope'] === 'string' ? datos['scope'] : undefined,
    };
  }

  private async asegurarOk(respuesta: Response): Promise<void> {
    if (respuesta.ok) return;
    const cuerpo = await this.leerJsonSeguro<ErrorCalendarJson>(respuesta);
    const razon = cuerpo?.error?.errors?.[0]?.reason;
    throw this.clasificar(respuesta.status, razon, {
      retryAfter: respuesta.headers.get('retry-after'),
    });
  }

  /**
   * Clasificación §9.3: 429/5xx/timeout/red reintentan (429 respeta
   * Retry-After); 404 y 409 son señales idempotentes del caller; 401/403 no
   * cuota son revocación o scopes insuficientes → `definitivoAcceso`;
   * `invalid_grant` en el endpoint de token → reconexión. El resto de 4xx es
   * error definitivo de la fila, nunca de la conexión.
   */
  private clasificar(
    status: number,
    codigoProveedor: string | undefined,
    contexto: { retryAfter: string | null; esTokenEndpoint?: boolean },
  ): ErrorGoogle {
    const retryAfterMs = this.retryAfterMs(contexto.retryAfter);
    if (contexto.esTokenEndpoint && codigoProveedor === 'invalid_grant') {
      return new ErrorGoogle('Google invalidó el grant', 'GOOGLE_INVALID_GRANT', {
        reintentable: false,
        invalidGrant: true,
      });
    }
    if (status === 404) {
      return new ErrorGoogle('Google respondió 404', 'GOOGLE_404', {
        reintentable: false,
        noEncontrado: true,
      });
    }
    if (status === 409) {
      return new ErrorGoogle('Google respondió 409', 'GOOGLE_409', {
        reintentable: false,
        conflicto: true,
      });
    }
    if (status === 429 || (status === 403 && RAZONES_CUOTA.has(codigoProveedor ?? ''))) {
      return new ErrorGoogle(`Google limitó la llamada (${status})`, `GOOGLE_${status}_CUOTA`, {
        reintentable: true,
        retryAfterMs,
      });
    }
    if (status === 401 || status === 403) {
      return new ErrorGoogle(
        `Google rechazó el acceso (${status})`,
        codigoProveedor === 'insufficientPermissions' ? 'GOOGLE_SCOPES' : `GOOGLE_${status}`,
        { reintentable: false, definitivoAcceso: true },
      );
    }
    if (status >= 500) {
      return new ErrorGoogle(`Google respondió ${status}`, `GOOGLE_${status}`, {
        reintentable: true,
        retryAfterMs,
      });
    }
    return new ErrorGoogle(`Google respondió ${status}`, `GOOGLE_${status}`, {
      reintentable: false,
    });
  }

  /** Retry-After viene en segundos HTTP; se traslada a ms si es parseable. */
  private retryAfterMs(cabecera: string | null): number | undefined {
    if (!cabecera) return undefined;
    const segundos = Number(cabecera.trim());
    if (!Number.isFinite(segundos) || segundos < 0) return undefined;
    return Math.min(segundos * 1000, 15 * 60_000);
  }

  private async fetchConTimeout(url: string, init?: RequestInit): Promise<Response> {
    const controlador = new AbortController();
    const timeout = setTimeout(() => controlador.abort(), TIMEOUT_GOOGLE_MS);
    let respuesta: Response;
    try {
      respuesta = await fetch(url, { ...init, signal: controlador.signal });
    } catch (error) {
      const abortado = error instanceof Error && error.name === 'AbortError';
      throw new ErrorGoogle(
        abortado ? 'Timeout llamando a Google' : 'Error de red llamando a Google',
        abortado ? 'GOOGLE_TIMEOUT' : 'GOOGLE_RED',
        { reintentable: true },
      );
    } finally {
      clearTimeout(timeout);
    }
    return respuesta;
  }

  /**
   * Parsea el cuerpo de error solo para el clasificador; un cuerpo muy grande
   * o no-JSON devuelve null y nunca sale del método.
   */
  private async leerJsonSeguro<T>(respuesta: Response): Promise<T | null> {
    try {
      const texto = await respuesta.text();
      if (texto.length > 10_000) return null;
      return JSON.parse(texto) as T;
    } catch {
      return null;
    }
  }
}
