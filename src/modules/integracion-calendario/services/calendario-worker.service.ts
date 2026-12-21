import { Inject, Injectable, Logger, OnApplicationShutdown, OnModuleInit } from '@nestjs/common';
import { ConfiguracionService } from '../../../config/configuracion.service';
import { TransactionRunner } from '../../../database/transaction-runner';
import { AuditoriaService } from '../../auditoria/auditoria.service';
import { SincronizacionDetalle, TenantActivo } from '../entities/calendario.entity';
import {
  ErrorGoogle,
  EventoEspejo,
  GOOGLE_CALENDAR_CLIENT,
  GoogleCalendarClient,
} from '../providers/google-calendar.client';
import { CalendarioRepository } from '../repositories/calendario.repository';
import { CifradoTokensService, ErrorCifradoTokens } from './cifrado-tokens.service';
import { generarEventoId } from './pkce';
import { aadRefreshToken, RevocacionCalendarioService } from './revocacion-calendario.service';
import { NOMBRE_CALENDARIO_APP } from './oauth-calendario.service';

const LOTE_POR_TENANT = 50;
const LOTE_REVOCACIONES = 20;
/** Lease suficiente para el timeout de 5 s por llamada más margen (§9.3.2). */
const LEASE_MS = 60_000;
/** §9.3.7: reintento inicial 1 min, backoff exponencial, tope 15 min, máx. 6. */
const ESPERA_INICIAL_MS = 60_000;
const ESPERA_MAX_MS = 15 * 60_000;
const MAX_INTENTOS = 6;

export function esperaReintentoMs(intentos: number): number {
  return Math.min(ESPERA_INICIAL_MS * 2 ** Math.max(intentos - 1, 0), ESPERA_MAX_MS);
}

/** Payload espejo §9.2: exactamente título, inicio/fin y zona; nada más. */
export function eventoEspejo(e: {
  inicio: string;
  fin: string;
  zonaHoraria: string;
}): EventoEspejo {
  return {
    summary: 'Turno',
    start: { dateTime: e.inicio, timeZone: e.zonaHoraria },
    end: { dateTime: e.fin, timeZone: e.zonaHoraria },
    visibility: 'private',
    reminders: { useDefault: true },
  };
}

/**
 * Worker del outbox `sincronizaciones_calendario` (anexo §9.3) y de las tareas
 * laterales de la integración: revocaciones best effort (§4.4.4), baja del
 * profesional (§4.6) y limpieza de inicios/rutas OAuth (§7).
 *
 * Corre en contexto `sistema`, tenant por tenant. Nunca mantiene locks de base
 * durante la llamada externa: reclama con lease en una tx corta, llama a
 * Google fuera de transacción y confirma en otra tx con la escritura
 * condicionada a `turno_actualizado_en` (§9.3.6).
 *
 * En tests no arranca el intervalo (`nodeEnv === 'test'`): las suites llaman
 * a `procesarVencidas()` explícitamente, como el worker de notificaciones.
 */
@Injectable()
export class CalendarioWorkerService implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger(CalendarioWorkerService.name);
  private timer?: NodeJS.Timeout;
  private enProceso = false;

  constructor(
    private readonly runner: TransactionRunner,
    private readonly repo: CalendarioRepository,
    private readonly cifrado: CifradoTokensService,
    private readonly revocacion: RevocacionCalendarioService,
    private readonly auditoria: AuditoriaService,
    private readonly configuracion: ConfiguracionService,
    @Inject(GOOGLE_CALENDAR_CLIENT) private readonly google: GoogleCalendarClient,
  ) {}

  onModuleInit(): void {
    const c = this.configuracion.obtener();
    if (c.nodeEnv === 'test') return;
    this.timer = setInterval(() => {
      void this.procesarSeguro();
    }, c.sincronizacionCalendarioIntervaloMs);
    this.timer.unref();
  }

  onApplicationShutdown(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
  }

  async procesarSeguro(): Promise<void> {
    if (this.enProceso) return;
    this.enProceso = true;
    try {
      await this.procesarVencidas();
    } catch (error) {
      this.logger.error(`Barrido de calendario falló: ${(error as Error).message}`);
    } finally {
      this.enProceso = false;
    }
  }

  /** Un barrido completo por tenants activos. Invocable desde tests. */
  async procesarVencidas(): Promise<void> {
    const tenants = await this.repo.tenantsActivos();
    for (const tenant of tenants) {
      try {
        await this.procesarBajasProfesionales(tenant.id);
        await this.procesarPendientes(tenant);
        await this.revocacion.procesarPendientes(tenant.id, LOTE_REVOCACIONES);
        await this.limpiezaOauth(tenant.id);
      } catch (error) {
        this.logger.error(
          `Barrido de calendario del tenant ${tenant.slug} falló: ${(error as Error).message}`,
        );
      }
    }
  }

  // ── Baja best effort del profesional (§4.6) ─────────────────────────────

  /**
   * Si el profesional pierde la membresía, queda desactivado o su legajo se
   * elimina, la conexión pasa a desconectada con sus pendientes canceladas; el
   * material cifrado queda para el barrido de revocación. La baja del tenant
   * entero no puede recorrerse así (su schema ya no resuelve como activo): el
   * vaciado corresponde a la operación de eliminación del tenant.
   */
  private async procesarBajasProfesionales(tenantId: string): Promise<void> {
    const bajas = await this.runner.runSistema(
      tenantId,
      (trx) => this.repo.conexionesConProfesionalDadoDeBaja(trx),
      { verEliminados: true },
    );
    for (const baja of bajas) {
      await this.runner.runSistema(tenantId, async (trx) => {
        await this.repo.desconectarConexion(trx, baja.id);
        await this.auditoria.registrar(trx, {
          accion: 'integracion_calendario.desconectar',
          recursoTipo: 'conexion_calendario',
          recursoId: baja.id,
          detalle: { proveedor: 'google', estado: 'desconectada', origen: 'baja_profesional' },
        });
      });
    }
  }

  // ── Limpieza operativa de inicios y rutas (§7) ──────────────────────────

  private async limpiezaOauth(tenantId: string): Promise<void> {
    await this.runner.runSistema(tenantId, async (trx) => {
      await this.repo.limpiarIniciosVencidos(trx);
      await this.repo.limpiarRuteosHuerfanos(trx);
    });
  }

  // ── Outbox de sincronización (§9.3) ─────────────────────────────────────

  private async procesarPendientes(tenant: TenantActivo): Promise<void> {
    const ids = await this.runner.runSistema(tenant.id, (trx) =>
      this.repo.reclamarPendientes(trx, LOTE_POR_TENANT, LEASE_MS),
    );
    if (!ids.length) return;
    // verEliminados: un turno eliminado lógicamente se trata como cancelado.
    const filas = await this.runner.runSistema(
      tenant.id,
      (trx) => this.repo.detallePendientes(trx, ids),
      { verEliminados: true },
    );

    const porConexion = new Map<string, SincronizacionDetalle[]>();
    for (const fila of filas) {
      const grupo = porConexion.get(fila.conexionId) ?? [];
      grupo.push(fila);
      porConexion.set(fila.conexionId, grupo);
    }
    for (const [conexionId, grupo] of porConexion) {
      try {
        await this.procesarConexion(tenant, conexionId, grupo);
      } catch (error) {
        this.logger.error(`Lote de conexión de calendario falló: ${(error as Error).message}`);
      }
    }
  }

  /**
   * §8.4: un access token en memoria por corrida y conexión; el refresh token
   * se descifra el menor tiempo posible y se reemplaza con escritura optimista
   * si Google lo rota. `invalid_grant`/acceso definitivo → requiere_reconexion
   * y las pendientes se cancelan; el secreto queda para la revocación del
   * barrido (§9.3.11).
   */
  private async procesarConexion(
    tenant: TenantActivo,
    conexionId: string,
    filas: SincronizacionDetalle[],
  ): Promise<void> {
    const conexion = filas[0].conexion;
    if (conexion.estado !== 'conectada' || !conexion.googleCalendarId) {
      // Carrera con una desconexión: lo reclamado no debe procesarse.
      await this.runner.runSistema(tenant.id, (trx) =>
        this.repo.cancelarPendientesDeConexion(trx, conexionId),
      );
      return;
    }

    const secreto = await this.runner.runSistema(tenant.id, (trx) =>
      this.repo.secretoDeConexion(trx, conexionId),
    );
    if (!secreto) {
      await this.marcarRequiereReconexion(tenant.id, conexionId, 'SECRETO_AUSENTE');
      return;
    }

    let refreshToken: string;
    try {
      refreshToken = this.cifrado.descifrar({
        ciphertext: secreto.refreshTokenCifrado,
        claveDatosEnvuelta: secreto.claveDatosEnvuelta,
        versionClave: secreto.versionClave,
        aad: aadRefreshToken({ tenantId: tenant.id, userId: secreto.userId, conexionId }),
      });
    } catch (error) {
      if (error instanceof ErrorCifradoTokens) {
        // §9.3.12: AEAD/KEK inválidos son incidente de seguridad/configuración;
        // no se relaja la verificación ni se reintenta con datos personales.
        await this.marcarRequiereReconexion(tenant.id, conexionId, `CIFRADO_${error.codigo}`);
        return;
      }
      throw error;
    }

    const configuracion = this.configuracion.obtener();
    let accessToken: string;
    try {
      const tokens = await this.google.renovarAccessToken({
        refreshToken,
        clientId: configuracion.googleClientId as string,
        clientSecret: configuracion.googleClientSecret as string,
      });
      accessToken = tokens.accessToken;
      if (tokens.refreshToken && tokens.refreshToken !== refreshToken) {
        await this.persistirRotacionRefresh(tenant.id, conexionId, secreto, tokens.refreshToken);
      }
    } catch (error) {
      if (error instanceof ErrorGoogle) {
        if (error.opciones.invalidGrant || error.opciones.definitivoAcceso) {
          await this.marcarRequiereReconexion(tenant.id, conexionId, error.codigo);
          return;
        }
        await this.reprogramarGrupo(tenant.id, filas, error);
        return;
      }
      throw error;
    } finally {
      refreshToken = '';
    }

    // §9.4: si el calendario de aplicación ya no existe se crea uno nuevo una
    // vez, se descartan los ids del anterior en turnos futuros/vigentes y se
    // encola la reconstrucción. Nunca se leen otros calendarios.
    let calendarId = conexion.googleCalendarId;
    let calendarioReemplazado = false;
    try {
      await this.google.obtenerCalendario(accessToken, calendarId);
    } catch (error) {
      if (!(error instanceof ErrorGoogle)) throw error;
      if (error.opciones.noEncontrado) {
        try {
          calendarId = await this.google.crearCalendario(accessToken, NOMBRE_CALENDARIO_APP);
        } catch (error2) {
          if (error2 instanceof ErrorGoogle) {
            if (error2.opciones.invalidGrant || error2.opciones.definitivoAcceso) {
              await this.marcarRequiereReconexion(tenant.id, conexionId, error2.codigo);
            } else {
              await this.reprogramarGrupo(tenant.id, filas, error2);
            }
            return;
          }
          throw error2;
        }
        await this.runner.runSistema(
          tenant.id,
          async (trx) => {
            await this.repo.actualizarGoogleCalendarId(trx, {
              conexionId,
              googleCalendarId: calendarId,
            });
            await this.repo.descartarEventIdsFuturos(trx, conexion.profesionalId);
            await this.repo.encolarTurnosProfesional(trx, conexion.profesionalId);
          },
          { verEliminados: true },
        );
        calendarioReemplazado = true;
      } else if (error.opciones.invalidGrant || error.opciones.definitivoAcceso) {
        await this.marcarRequiereReconexion(tenant.id, conexionId, error.codigo);
        return;
      } else {
        await this.reprogramarGrupo(tenant.id, filas, error);
        return;
      }
    }

    for (const fila of filas) {
      const seguir = await this.procesarFila(
        tenant,
        conexionId,
        calendarId,
        accessToken,
        fila,
        calendarioReemplazado,
      );
      // El access token murió: el resto del lote se reintenta en otra corrida.
      if (!seguir) return;
    }
  }

  /**
   * Decide la acción desde el estado ACTUAL del turno (§7, §9.1):
   * - cancelado o eliminado → borrar el espejo (404 = éxito idempotente) y
   *   limpiar `turnos.google_event_id` al confirmar;
   * - vigente sin id → crear con el id opaco propuesto guardado en la fila;
   * - vigente con id → actualizar (404 = recrear con el mismo id);
   * - vigente ya pasado sin id → no se crea nada (minimización §9.1).
   *
   * Devuelve false cuando la conexión quedó `requiere_reconexion` y no tiene
   * sentido seguir con el lote.
   */
  private async procesarFila(
    tenant: TenantActivo,
    conexionId: string,
    calendarId: string,
    accessToken: string,
    fila: SincronizacionDetalle,
    calendarioReemplazado: boolean,
  ): Promise<boolean> {
    const t = fila.turno;
    if (!t) {
      await this.marcarFallida(tenant.id, fila, 'TURNO_INEXISTENTE');
      return true;
    }
    const payload = eventoEspejo({
      inicio: t.inicio,
      fin: t.fin,
      zonaHoraria: tenant.zonaHoraria,
    });
    const turnoPasado = new Date(t.fin).getTime() <= Date.now();

    try {
      if (t.eliminado || t.estado === 'cancelado') {
        const eventoId = t.googleEventId ?? fila.googleEventId;
        if (eventoId) {
          try {
            await this.google.borrarEvento(accessToken, calendarId, eventoId);
          } catch (error) {
            if (!(error instanceof ErrorGoogle) || !error.opciones.noEncontrado) throw error;
            // §9.3.10: 404 al borrar es éxito idempotente y limpia el id.
          }
        }
        await this.confirmar(tenant.id, fila, null);
        return true;
      }

      let eventoId = t.googleEventId ?? fila.googleEventId;
      if (calendarioReemplazado && t.estado !== 'cancelado') {
        // El id anterior apunta al calendario viejo: se crea uno nuevo.
        eventoId = null;
      }

      if (!eventoId) {
        if (turnoPasado) {
          // Turno vigente pero ya pasado y sin espejo: no se crea nada (§9.1).
          await this.confirmar(tenant.id, fila, undefined);
          return true;
        }
        const propuesto = generarEventoId();
        await this.runner.runSistema(tenant.id, (trx) =>
          this.repo.fijarEventoId(trx, fila.id, propuesto),
        );
        try {
          await this.google.insertarEvento(accessToken, calendarId, { id: propuesto, ...payload });
        } catch (error) {
          // §9.2: un 409 por ese id es creación ya efectuada → se reconcilia
          // pisando el contenido con el estado de la base (la base manda).
          if (!(error instanceof ErrorGoogle) || !error.opciones.conflicto) throw error;
          await this.google.actualizarEvento(accessToken, calendarId, propuesto, payload);
        }
        await this.confirmar(tenant.id, fila, propuesto);
        return true;
      }

      try {
        await this.google.actualizarEvento(accessToken, calendarId, eventoId, payload);
      } catch (error) {
        // §9.3.10: 404 al actualizar = el evento desapareció → se recrea con
        // el mismo id (creación idempotente).
        if (!(error instanceof ErrorGoogle) || !error.opciones.noEncontrado) throw error;
        try {
          await this.google.insertarEvento(accessToken, calendarId, { id: eventoId, ...payload });
        } catch (error2) {
          if (!(error2 instanceof ErrorGoogle) || !error2.opciones.conflicto) throw error2;
          await this.google.actualizarEvento(accessToken, calendarId, eventoId, payload);
        }
      }
      await this.confirmar(tenant.id, fila, eventoId);
      return true;
    } catch (error) {
      return await this.resolverError(tenant.id, conexionId, fila, error);
    }
  }

  /**
   * Confirmación §9.3.6: la escritura de `turnos.google_event_id` y el pase a
   * `enviada` son una sola transacción condicionada a que `turno_actualizado_en`
   * siga igual que al reclamar. Si cambió durante la llamada a Google, la fila
   * queda pendiente para reevaluar el estado final (sin lease).
   */
  private async confirmar(
    tenantId: string,
    fila: SincronizacionDetalle,
    eventoIdParaTurno: string | null | undefined,
  ): Promise<void> {
    await this.runner.runSistema(tenantId, (trx) =>
      this.repo.confirmarSincronizacion(trx, {
        sincId: fila.id,
        turnoId: fila.turnoId,
        versionLeida: fila.turnoActualizadoEn,
        eventoIdParaTurno,
      }),
    );
  }

  /**
   * Clasificación del fallo de una fila (§9.3.8-13):
   * - invalid_grant / acceso definitivo → `requiere_reconexion` + pendientes
   *   canceladas (el secreto queda para la revocación del barrido);
   * - reintentable → backoff exponencial respetando Retry-After hasta 6
   *   intentos; en el tope queda `fallida` con código acotado;
   * - otro error → `fallida` definitiva de la fila, nunca de la conexión.
   *
   * Devuelve false si la conexión pasó a requiere_reconexion.
   */
  private async resolverError(
    tenantId: string,
    conexionId: string,
    fila: SincronizacionDetalle,
    error: unknown,
  ): Promise<boolean> {
    const g = error instanceof ErrorGoogle ? error : null;
    if (g && (g.opciones.invalidGrant || g.opciones.definitivoAcceso)) {
      await this.marcarRequiereReconexion(tenantId, conexionId, g.codigo);
      return false;
    }
    const codigo = g?.codigo ?? 'ERROR_INTERNO';
    const reintentable = g ? g.opciones.reintentable : true;
    const intentos = fila.intentos + 1;
    if (reintentable && intentos < MAX_INTENTOS) {
      const espera = g?.opciones.retryAfterMs ?? esperaReintentoMs(intentos);
      await this.runner.runSistema(tenantId, (trx) =>
        this.repo.reprogramarPendiente(trx, {
          sincId: fila.id,
          intentos,
          errorCodigo: codigo,
          programadaPara: new Date(Date.now() + espera),
        }),
      );
      return true;
    }
    await this.marcarFallida(tenantId, fila, codigo, intentos);
    return true;
  }

  /** El grupo comparte la llamada que falló: mismas consecuencias por fila. */
  private async reprogramarGrupo(
    tenantId: string,
    filas: SincronizacionDetalle[],
    error: ErrorGoogle,
  ): Promise<void> {
    for (const fila of filas) {
      await this.resolverError(tenantId, fila.conexionId, fila, error);
    }
  }

  private async marcarFallida(
    tenantId: string,
    fila: SincronizacionDetalle,
    codigo: string,
    intentos?: number,
  ): Promise<void> {
    await this.runner.runSistema(tenantId, async (trx) => {
      await this.repo.marcarFallida(trx, {
        sincId: fila.id,
        intentos: intentos ?? fila.intentos + 1,
        errorCodigo: codigo,
      });
      await this.auditoria.registrar(trx, {
        accion: 'integracion_calendario.sincronizacion_fallida',
        recursoTipo: 'conexion_calendario',
        recursoId: fila.conexionId,
        detalle: { proveedor: 'google', codigo },
      });
    });
  }

  /**
   * §9.3.11: la conexión pasa a `requiere_reconexion` y sus pendientes se
   * cancelan en la misma transacción que la auditoría. El secreto no se toca:
   * el barrido de revocación lo toma porque la conexión ya no está conectada.
   */
  private async marcarRequiereReconexion(
    tenantId: string,
    conexionId: string,
    codigo: string,
  ): Promise<void> {
    const marcada = await this.runner.runSistema(tenantId, async (trx) => {
      const ok = await this.repo.marcarRequiereReconexion(trx, { conexionId, codigo });
      if (ok) {
        await this.auditoria.registrar(trx, {
          accion: 'integracion_calendario.requiere_reconexion',
          recursoTipo: 'conexion_calendario',
          recursoId: conexionId,
          detalle: { proveedor: 'google', estado: 'requiere_reconexion', codigo },
        });
      }
      return ok;
    });
    if (marcada) {
      this.logger.warn('Conexión de calendario pasó a requiere_reconexion');
    }
  }

  /**
   * §8.4: si Google rotó el refresh token se cifra y escribe con actualización
   * optimista sobre `version_secreto`. Si otra corrida ya rotó el secreto se
   * relee la versión vigente y se reintenta una vez; si aun así pierde la
   * carrera, el token recibido se descarta de memoria sin pisar nada.
   */
  private async persistirRotacionRefresh(
    tenantId: string,
    conexionId: string,
    secreto: { userId: string; versionSecreto: number },
    nuevoRefreshToken: string,
  ): Promise<void> {
    const aad = aadRefreshToken({ tenantId, userId: secreto.userId, conexionId });
    const cifradoNuevo = this.cifrado.cifrar(nuevoRefreshToken, aad);
    let ok = await this.runner.runSistema(tenantId, (trx) =>
      this.repo.actualizarSecretoOptimista(trx, {
        conexionId,
        refreshTokenCifrado: cifradoNuevo.ciphertext,
        claveDatosEnvuelta: cifradoNuevo.claveDatosEnvuelta,
        versionClave: cifradoNuevo.versionClave,
        versionEsperada: secreto.versionSecreto,
      }),
    );
    if (ok) return;
    const vigente = await this.runner.runSistema(tenantId, (trx) =>
      this.repo.secretoDeConexion(trx, conexionId),
    );
    if (vigente && vigente.versionSecreto !== secreto.versionSecreto) {
      ok = await this.runner.runSistema(tenantId, (trx) =>
        this.repo.actualizarSecretoOptimista(trx, {
          conexionId,
          refreshTokenCifrado: cifradoNuevo.ciphertext,
          claveDatosEnvuelta: cifradoNuevo.claveDatosEnvuelta,
          versionClave: cifradoNuevo.versionClave,
          versionEsperada: vigente.versionSecreto,
        }),
      );
    }
    if (!ok) {
      this.logger.warn('Rotación de refresh token descartada por carrera de versiones');
    }
  }
}
