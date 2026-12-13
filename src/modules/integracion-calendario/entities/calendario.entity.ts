/**
 * Entidades internas del módulo de integración Google Calendar (anexo §7).
 * Nunca transportan tokens en claro ni ciphertext hacia el exterior del módulo:
 * `refreshTokenCifrado`/`pkceVerifierCifrado`/`claveDatosEnvuelta` son bytea que
 * solo manejan repository + CifradoTokensService dentro de una unidad de trabajo.
 */

export type EstadoConexionDb = 'conectada' | 'requiere_reconexion' | 'desconectada';

/** Lo que la API expone: `desconectada` nunca se devuelve, es `sin_conexion`. */
export type EstadoConexionVisible = 'sin_conexion' | 'conectada' | 'requiere_reconexion';

export interface ConexionCalendario {
  id: string;
  userId: string;
  profesionalId: string;
  estado: EstadoConexionDb;
  cuentaGoogleId: string | null;
  emailCuenta: string | null;
  googleCalendarId: string | null;
  scopes: string[] | null;
  conectadaEn: string | null;
  ultimoErrorCodigo: string | null;
}

export interface InicioCalendario {
  id: string;
  userId: string;
  profesionalId: string;
  pkceVerifierCifrado: Buffer;
  claveDatosEnvuelta: Buffer;
  versionClave: number;
}

export interface SecretoCalendario {
  conexionId: string;
  refreshTokenCifrado: Buffer;
  claveDatosEnvuelta: Buffer;
  versionClave: number;
  versionSecreto: number;
  revocacionPendiente: boolean;
  revocacionIntentos: number;
  revocacionLimiteEn: string | null;
  /** user_id dueño de la conexión: entra al AAD del sobre. */
  userId: string;
}

/** Fila del outbox reclamada con el estado actual del turno y de la conexión. */
export interface SincronizacionDetalle {
  id: string;
  conexionId: string;
  turnoId: string;
  /** Id opaco ya guardado en la fila (propuesto); puede ser null. */
  googleEventId: string | null;
  turnoActualizadoEn: string;
  intentos: number;
  turno: {
    estado: string;
    inicio: string;
    fin: string;
    eliminado: boolean;
    googleEventId: string | null;
  } | null;
  conexion: {
    estado: EstadoConexionDb;
    googleCalendarId: string | null;
    userId: string;
    profesionalId: string;
  };
}

/** Secreto de una conexión ya no vigente pendiente de revocación best effort. */
export interface SecretoParaRevocar extends SecretoCalendario {
  proximaRevocacionEn: string | null;
}

export interface TenantActivo {
  id: string;
  slug: string;
  zonaHoraria: string;
}
