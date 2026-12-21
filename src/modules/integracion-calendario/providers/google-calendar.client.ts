/**
 * Cliente de Google OAuth + Calendar API (anexo §3, §4, §9).
 *
 * Interfaz inyectable (`GOOGLE_CALENDAR_CLIENT`): los e2e la reemplazan por un
 * mock que captura llamadas y programa fallos. La implementación HTTP vive en
 * google-calendar-http.client.ts. Ningún método recibe ni devuelve secretos
 * persistibles: el access token viaja como parámetro y muere en memoria.
 *
 * El payload del evento espejo es exactamente el del anexo §9.2: título
 * `Turno`, inicio/fin con zona IANA del tenant y `visibility: private`.
 * Sin description, location, attendees ni extendedProperties.
 */

export const GOOGLE_CALENDAR_CLIENT = Symbol('GOOGLE_CALENDAR_CLIENT');

export const SCOPE_CALENDAR = 'https://www.googleapis.com/auth/calendar.app.created';
/** Scopes pedidos en la URL de autorización (§3): Calendar + identidad mínima. */
export const SCOPES_SOLICITADOS = ['openid', 'email', SCOPE_CALENDAR] as const;

export interface TokensGoogle {
  accessToken: string;
  refreshToken?: string;
  expiresInSeg?: number;
  /** Lista separada por espacios tal como la devuelve el endpoint de token. */
  scope?: string;
}

export interface IdentidadCuentaGoogle {
  /** `sub` OIDC estable de la cuenta autorizante; null si no se pudo obtener. */
  sub: string | null;
  email: string | null;
}

/** Payload lógico del evento espejo (§9.2); jamás datos del paciente. */
export interface EventoEspejo {
  summary: 'Turno';
  start: { dateTime: string; timeZone: string };
  end: { dateTime: string; timeZone: string };
  visibility: 'private';
  reminders: { useDefault: boolean };
}

export interface GoogleCalendarClient {
  /** Intercambio code + PKCE del callback (token endpoint, formulario). */
  intercambiarCodigo(e: {
    code: string;
    codeVerifier: string;
    redirectUri: string;
    clientId: string;
    clientSecret: string;
  }): Promise<TokensGoogle>;

  /** Renovación del access token con el refresh token (solo en memoria). */
  renovarAccessToken(e: {
    refreshToken: string;
    clientId: string;
    clientSecret: string;
  }): Promise<TokensGoogle>;

  /**
   * Revocación best effort: POST /revoke con el token en el cuerpo formulario.
   * Devuelve `true` si quedó confirmado o el token ya era inválido.
   */
  revocarToken(token: string): Promise<void>;

  /** userinfo OIDC server-to-server; solo sub/email (§4.2.7). */
  obtenerUserInfo(accessToken: string): Promise<IdentidadCuentaGoogle>;

  /** calendars.get: 200 si el calendario de aplicación sigue accesible. */
  obtenerCalendario(accessToken: string, calendarId: string): Promise<void>;

  /** calendars.insert: crea el calendario secundario de aplicación. */
  crearCalendario(accessToken: string, summary: string): Promise<string>;

  /** events.insert con el id opaco ya generado (creación idempotente). */
  insertarEvento(
    accessToken: string,
    calendarId: string,
    evento: EventoEspejo & { id: string },
  ): Promise<void>;

  /** events.update: el contenido de la base pisa el de Google (§9.1). */
  actualizarEvento(
    accessToken: string,
    calendarId: string,
    eventoId: string,
    evento: EventoEspejo,
  ): Promise<void>;

  /** events.delete: 404 ya es éxito idempotente para el caller (§9.3.10). */
  borrarEvento(accessToken: string, calendarId: string, eventoId: string): Promise<void>;
}

/**
 * Error clasificado de la llamada a Google. `codigo` es acotado y seguro de
 * persistir en `ultimo_error_codigo` (§9.3.13: nunca el cuerpo crudo).
 *
 * Clasificación para el worker:
 * - `invalidGrant`: el refresh token dejó de servir → `requiere_reconexion`.
 * - `definitivoAcceso`: 401/403 definitivo (revocación o scopes insuficientes)
 *   → `requiere_reconexion` (§9.3.11).
 * - `noEncontrado`: 404 → recrear al actualizar; éxito al borrar (§9.3.10).
 * - `conflicto`: 409 al insertar → creación ya efectuada, reconciliar (§9.2).
 * - `tokenInvalido`: el endpoint de revocación dice que el token ya no servía
 *   → la revocación se considera confirmada (§4.4.3).
 * - `reintentable`: 429/5xx/timeout/red → backoff exponencial; `retryAfterMs`
 *   traslada `Retry-After` cuando viene (§9.3.8).
 */
export class ErrorGoogle extends Error {
  constructor(
    mensaje: string,
    public readonly codigo: string,
    public readonly opciones: {
      reintentable: boolean;
      retryAfterMs?: number;
      noEncontrado?: boolean;
      invalidGrant?: boolean;
      conflicto?: boolean;
      definitivoAcceso?: boolean;
      tokenInvalido?: boolean;
    },
  ) {
    super(mensaje);
    this.name = 'ErrorGoogle';
  }
}
