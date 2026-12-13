import { Inject, Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { ConfiguracionService } from '../../../config/configuracion.service';
import { TransactionRunner } from '../../../database/transaction-runner';
import { Trx } from '../../../database/db-driver';
import { AuditoriaService } from '../../auditoria/auditoria.service';
import { CalendarioRepository } from '../repositories/calendario.repository';
import { ErrorIntegracionCalendario } from '../errores/error-integracion-calendario';
import {
  ErrorGoogle,
  GOOGLE_CALENDAR_CLIENT,
  GoogleCalendarClient,
  IdentidadCuentaGoogle,
  SCOPE_CALENDAR,
} from '../providers/google-calendar.client';
import { CifradoTokensService, ErrorCifradoTokens } from './cifrado-tokens.service';
import { sha256Hex } from './pkce';
import { oauthGoogleHabilitado } from './conexion-calendario.service';
import { aadRefreshToken } from './revocacion-calendario.service';

/** Nombre por defecto del calendario secundario de aplicación (anexo §3). */
export const NOMBRE_CALENDARIO_APP = 'Turnos del Colegio';

export type ResultadoCallback = 'conectado' | 'error';

/**
 * Callback público `GET /v1/agenda/calendario/google/callback` (anexo §4.2).
 *
 * No hay sesión ni tenant en la ruta: el `state` hash resuelve el tenant por
 * el índice público `public.ruteo_oauth_calendario` y todo el trabajo del
 * tenant corre en contexto `sistema`. Cualquier `state` inválido, vencido,
 * reutilizado o ajeno produce el mismo resultado genérico `error` — el
 * controller lo convierte en el redirect opaco al frontend configurado.
 *
 * Privacidad (§4.2, §6, §12): `code`, `state`, verifier y tokens jamás van a
 * logs ni auditoría; el callback no acepta `returnUrl` arbitrario.
 */
@Injectable()
export class OauthCalendarioService {
  private readonly logger = new Logger(OauthCalendarioService.name);

  constructor(
    private readonly runner: TransactionRunner,
    private readonly repo: CalendarioRepository,
    private readonly cifrado: CifradoTokensService,
    private readonly auditoria: AuditoriaService,
    private readonly configuracion: ConfiguracionService,
    @Inject(GOOGLE_CALENDAR_CLIENT) private readonly google: GoogleCalendarClient,
  ) {}

  /**
   * Devuelve el resultado opaco para el redirect final. Lanza
   * ErrorIntegracionCalendario solo si falta la configuración de destino,
   * porque sin ella no hay redirect seguro posible.
   */
  async procesarCallback(e: {
    code?: string;
    state?: string;
    error?: string;
  }): Promise<ResultadoCallback> {
    const configuracion = this.configuracion.obtener();
    if (!oauthGoogleHabilitado(configuracion)) {
      throw new ErrorIntegracionCalendario('INTEGRACION_DESHABILITADA');
    }
    if (!e.state) return 'error';

    const stateHash = sha256Hex(e.state);
    const tenantId = await this.runner.runSinTenant((trx) =>
      this.repo.tenantIdPorInicio(trx, stateHash),
    );
    if (!tenantId) return 'error';

    // §4.2.3: el inicio queda usado antes del intercambio para impedir replay.
    // La escritura condicionada rechaza vencidos, reusados y ajenos al tenant.
    const inicio = await this.runner.runSistema(tenantId, (trx) =>
      this.repo.marcarInicioUsado(trx, stateHash),
    );
    if (!inicio) {
      await this.auditarCallback(tenantId, 'error', null);
      return 'error';
    }

    try {
      // §4.2.4: `error` de Google o falta de `code` terminan en error genérico.
      if (e.error || !e.code) {
        return await this.fallar(tenantId, stateHash, inicio.id, 'oauth');
      }
      return await this.completarConexion(tenantId, stateHash, inicio, e.code);
    } catch (error) {
      // Fallo interno inesperado: mismo resultado genérico, sin detalles.
      this.logger.error(`Callback de calendario falló: ${(error as Error).message}`);
      await this.limpiarInicio(tenantId, stateHash, inicio.id);
      await this.auditarCallback(tenantId, 'error', null);
      return 'error';
    }
  }

  /** Redirect configurado con el resultado opaco; nunca una URL del cliente. */
  urlResultado(resultado: ResultadoCallback): string {
    const base = this.configuracion.obtener().googleCalendarFrontendResultUrl as string;
    const url = new URL(base);
    url.searchParams.set('calendario', resultado);
    return url.toString();
  }

  /**
   * §4.2.5-4.2.10: intercambio del code, validación de scope y refresh token,
   * identidad opcional, calendario de aplicación y persistencia atómica de la
   * conexión nueva (las anteriores quedan desconectadas para revocación).
   */
  private async completarConexion(
    tenantId: string,
    stateHash: string,
    inicio: {
      id: string;
      userId: string;
      profesionalId: string;
      pkceVerifierCifrado: Buffer;
      claveDatosEnvuelta: Buffer;
      versionClave: number;
    },
    code: string,
  ): Promise<ResultadoCallback> {
    const configuracion = this.configuracion.obtener();
    let codeVerifier: string;
    try {
      codeVerifier = this.cifrado.descifrar({
        ciphertext: inicio.pkceVerifierCifrado,
        claveDatosEnvuelta: inicio.claveDatosEnvuelta,
        versionClave: inicio.versionClave,
        aad: {
          tenantId,
          userId: inicio.userId,
          proveedor: 'google',
          tipo: 'pkce_verifier',
          sujetoTipo: 'inicio',
          sujetoId: inicio.id,
        },
      });
    } catch (error) {
      if (error instanceof ErrorCifradoTokens) {
        return await this.fallar(tenantId, stateHash, inicio.id, 'cifrado');
      }
      throw error;
    }

    let tokens;
    try {
      tokens = await this.google.intercambiarCodigo({
        code,
        codeVerifier,
        redirectUri: configuracion.googleCalendarRedirectUri as string,
        clientId: configuracion.googleClientId as string,
        clientSecret: configuracion.googleClientSecret as string,
      });
    } catch (error) {
      if (error instanceof ErrorGoogle) {
        return await this.fallar(tenantId, stateHash, inicio.id, 'intercambio');
      }
      throw error;
    } finally {
      codeVerifier = '';
    }

    // §4.2.6: sin el scope de Calendar o sin refresh token la conexión no se
    // activa; los tokens recibidos se revocan best effort y se descartan.
    const scopes = (tokens.scope ?? '').split(' ').filter(Boolean);
    if (!scopes.includes(SCOPE_CALENDAR) || !tokens.refreshToken) {
      await this.revocarTokensRecibidos(tokens.refreshToken ?? tokens.accessToken);
      return await this.fallar(tenantId, stateHash, inicio.id, 'scope');
    }
    const refreshToken: string = tokens.refreshToken;

    // §4.2.7: identidad opcional; sin ella la conexión queda activa igual.
    let cuenta: IdentidadCuentaGoogle = { sub: null, email: null };
    if (scopes.includes('openid') && scopes.includes('email')) {
      try {
        cuenta = await this.google.obtenerUserInfo(tokens.accessToken);
      } catch {
        cuenta = { sub: null, email: null };
      }
    }

    // §4.2.8/§4.5: reutiliza el calendario previo si sigue accesible; si no
    // existe más se crea uno nuevo (sin leer otros calendarios).
    let calendarId = await this.runner.runSistema(tenantId, (trx) =>
      this.repo.ultimoGoogleCalendarId(trx, inicio.profesionalId),
    );
    let calendarioNuevo = false;
    try {
      if (calendarId) {
        try {
          await this.google.obtenerCalendario(tokens.accessToken, calendarId);
        } catch (error) {
          if (error instanceof ErrorGoogle && error.opciones.noEncontrado) {
            calendarId = null;
          } else {
            throw error;
          }
        }
      }
      if (!calendarId) {
        calendarId = await this.google.crearCalendario(tokens.accessToken, NOMBRE_CALENDARIO_APP);
        calendarioNuevo = true;
      }
    } catch (error) {
      if (error instanceof ErrorGoogle) {
        await this.revocarTokensRecibidos(refreshToken);
        return await this.fallar(tenantId, stateHash, inicio.id, 'calendario');
      }
      throw error;
    }

    // §4.2.9-10: la conexión nueva, su secreto cifrado, la baja de las
    // anteriores, el cierre del inicio y la sincronización inicial se
    // confirman en una sola transacción.
    const conexionId = randomUUID();
    try {
      // verEliminados: la sincronización inicial también encola turnos
      // eliminados lógicamente que conservan google_event_id (espejos a borrar).
      await this.runner.runSistema(
        tenantId,
        async (trx) => {
          await this.repo.desconectarAnteriores(trx, {
            profesionalId: inicio.profesionalId,
            excluirId: conexionId,
          });
          await this.repo.insertarConexion(trx, {
            id: conexionId,
            userId: inicio.userId,
            profesionalId: inicio.profesionalId,
            cuentaGoogleId: cuenta.sub,
            emailCuenta: cuenta.email,
            googleCalendarId: calendarId,
            scopes,
          });
          const secreto = this.cifrado.cifrar(
            refreshToken,
            aadRefreshToken({ tenantId, userId: inicio.userId, conexionId }),
          );
          await this.repo.insertarSecreto(trx, {
            conexionId,
            refreshTokenCifrado: secreto.ciphertext,
            claveDatosEnvuelta: secreto.claveDatosEnvuelta,
            versionClave: secreto.versionClave,
          });
          await this.repo.eliminarInicio(trx, inicio.id);
          await this.repo.borrarRuteoInicio(trx, stateHash);
          if (calendarioNuevo) {
            // §4.5/§9.4: los ids del calendario anterior ya no describen eventos
            // alcanzables; los turnos vigentes se recrean limpios. Los cancelados
            // conservan el id para que el worker borre (o confirme 404) el espejo.
            await this.repo.descartarEventIdsFuturos(trx, inicio.profesionalId);
          }
          await this.repo.encolarTurnosProfesional(trx, inicio.profesionalId);
          await this.auditarCallbackTrx(trx, 'exito', conexionId);
        },
        { verEliminados: true },
      );
    } catch (error) {
      // Persistencia fallida tras el intercambio (§4.2): revocar best effort
      // el refresh token recibido antes de descartarlo de memoria.
      await this.revocarTokensRecibidos(refreshToken);
      throw error;
    }

    return 'conectado';
  }

  /** Camino común de error genérico: limpia el inicio y audita el fracaso. */
  private async fallar(
    tenantId: string,
    stateHash: string,
    inicioId: string,
    _paso: string,
  ): Promise<ResultadoCallback> {
    await this.limpiarInicio(tenantId, stateHash, inicioId);
    await this.auditarCallback(tenantId, 'error', null);
    return 'error';
  }

  private async limpiarInicio(
    tenantId: string,
    stateHash: string,
    inicioId: string,
  ): Promise<void> {
    await this.runner.runSistema(tenantId, async (trx) => {
      await this.repo.eliminarInicio(trx, inicioId);
      await this.repo.borrarRuteoInicio(trx, stateHash);
    });
  }

  /**
   * §4.2: si el flujo falla después del intercambio pero antes de persistir,
   * se intenta revocar el token recibido antes de descartarlo. Nunca se
   * escribe en logs ni se propaga al resultado del callback.
   */
  private async revocarTokensRecibidos(token: string | undefined): Promise<void> {
    if (!token) return;
    try {
      await this.google.revocarToken(token);
    } catch {
      // Best effort: el resultado del callback no cambia por la revocación.
    }
  }

  private async auditarCallback(
    tenantId: string,
    resultado: 'exito' | 'error',
    conexionId: string | null,
  ): Promise<void> {
    await this.runner
      .runSistema(tenantId, (trx) => this.auditarCallbackTrx(trx, resultado, conexionId))
      .catch(() => undefined);
  }

  private async auditarCallbackTrx(
    trx: Trx,
    resultado: 'exito' | 'error',
    conexionId: string | null,
  ): Promise<void> {
    await this.auditoria.registrar(trx, {
      accion: 'integracion_calendario.callback',
      recursoTipo: 'conexion_calendario',
      recursoId: conexionId,
      detalle: { proveedor: 'google', resultado },
    });
  }
}
