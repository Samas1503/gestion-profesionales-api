import { Inject, Injectable, Logger, OnApplicationShutdown, OnModuleInit } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { ConfiguracionService } from '../../../config/configuracion.service';
import { TransactionRunner } from '../../../database/transaction-runner';
import { NotificacionVencida, TenantActivo } from '../entities/notificacion.entity';
import { fechaHoraEnZona } from '../fecha-hora';
import {
  ErrorMensajeria,
  PROVEEDOR_MENSAJERIA,
  ProveedorMensajeria,
} from '../providers/mensajeria-provider';
import { NotificacionesRepository } from '../repositories/notificaciones.repository';
import {
  TITULO_BOTON_CONFIRMO,
  TITULO_BOTON_REPROGRAMAR,
  textoOtp,
  textoRecordatorio24h,
  textoRecordatorio2h,
} from '../textos';

/**
 * RN-2.15: hasta 3 reintentos después del envío inicial, con esperas
 * crecientes de 5 minutos, 30 minutos y 2 horas (PA, 2026-12-11). El índice
 * es la cantidad de intentos ya fallidos (`intentos` de la fila).
 */
export const ESPERAS_REINTENTO_MS = [5 * 60_000, 30 * 60_000, 2 * 60 * 60_000] as const;
export const MAX_INTENTOS = 3;
const LOTE_POR_TENANT = 50;

const PLANTILLAS_CON_TURNO = new Set(['recordatorio_24h', 'recordatorio_2h']);
const PLANTILLAS_OTP = new Set(['otp_paciente', 'otp']);

type MensajeSaliente =
  | { tipo: 'texto'; destino: string; texto: string }
  | {
      tipo: 'botones';
      destino: string;
      texto: string;
      botones: { id: string; titulo: string }[];
    };

function sha256Texto(valor: string): string {
  return createHash('sha256').update(valor).digest('hex');
}

function enlaceAccion(base: string, token: string): string {
  const raiz = base.endsWith('/') ? base.slice(0, -1) : base;
  return `${raiz}/turnos/accion/${token}`;
}

/**
 * Worker de la cola `notificaciones` (HU-2.10, RN-2.15). Corre dentro de la
 * API sin sesión de usuario: barre `public.tenants` activos y procesa cada
 * vencida en contexto sistema (`runSistema`).
 *
 * Control en tests: no arranca el intervalo si `NODE_ENV === 'test'`; las
 * pruebas llaman a `procesarVencidas()` explícitamente. `procesarSeguro`
 * serializa corridas para que dos ticks no se pisen.
 *
 * El envío HTTP queda fuera de la transacción: primero se crean los tokens de
 * `acciones_turno` en una transacción sistema (el mensaje nunca lleva un enlace
 * que todavía no resuelve), después se llama al proveedor y finalmente
 * `resolver_envio_notificacion` aplica el resultado solo si la fila sigue
 * `pendiente` (esa condición es el claim: una cancelación o un envío a mano
 * en el ínterin no se pisa).
 */
@Injectable()
export class NotificacionesWorkerService implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger(NotificacionesWorkerService.name);
  private timer?: NodeJS.Timeout;
  private enProceso = false;

  constructor(
    private readonly runner: TransactionRunner,
    private readonly repo: NotificacionesRepository,
    private readonly configuracion: ConfiguracionService,
    @Inject(PROVEEDOR_MENSAJERIA) private readonly proveedor: ProveedorMensajeria,
  ) {}

  onModuleInit(): void {
    const c = this.configuracion.obtener();
    // En test el worker no corre solo: las suites disparan procesarVencidas().
    if (c.nodeEnv === 'test') return;
    this.timer = setInterval(() => {
      void this.procesarSeguro();
    }, c.notificacionesIntervaloMs);
    // El intervalo no debe sostener el proceso si el resto ya cerró.
    this.timer.unref();
  }

  onApplicationShutdown(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
  }

  /** Punto de entrada del intervalo: nunca deja dos corridas simultáneas. */
  async procesarSeguro(): Promise<void> {
    if (this.enProceso) return;
    this.enProceso = true;
    try {
      await this.procesarVencidas();
    } catch (error) {
      // Solo el mensaje del error de infraestructura: jamás datos del lote.
      this.logger.error(`Barrido de notificaciones falló: ${(error as Error).message}`);
    } finally {
      this.enProceso = false;
    }
  }

  /** Un barrido completo por tenants activos. Invocable desde tests. */
  async procesarVencidas(limitePorTenant = LOTE_POR_TENANT): Promise<void> {
    const tenants = await this.repo.tenantsActivos();
    for (const tenant of tenants) {
      try {
        await this.procesarTenant(tenant, limitePorTenant);
      } catch (error) {
        this.logger.error(
          `Barrido de notificaciones del tenant ${tenant.slug} falló: ${(error as Error).message}`,
        );
      }
    }
  }

  private async procesarTenant(tenant: TenantActivo, limite: number): Promise<void> {
    const vencidas = await this.runner.runSistema(tenant.id, (trx) =>
      this.repo.vencidas(trx, limite),
    );
    for (const n of vencidas) {
      await this.procesarUna(tenant, n);
    }
  }

  private async procesarUna(tenant: TenantActivo, n: NotificacionVencida): Promise<void> {
    let mensaje: MensajeSaliente | null;
    try {
      mensaje = await this.prepararMensaje(tenant, n);
    } catch (error) {
      await this.resolver(tenant, n, error);
      return;
    }
    if (!mensaje) return;

    try {
      if (mensaje.tipo === 'botones') {
        await this.proveedor.enviarBotones(mensaje.destino, mensaje.texto, mensaje.botones);
      } else {
        await this.proveedor.enviarTexto(mensaje.destino, mensaje.texto);
      }
      await this.runner.runSistema(tenant.id, (trx) =>
        this.repo.resolverEnvio(trx, {
          id: n.id,
          exito: true,
          errorCodigo: null,
          reprogramarPara: null,
        }),
      );
    } catch (error) {
      await this.resolver(tenant, n, error);
    }
  }

  /**
   * Reintentos de RN-2.15: reintentable con intentos < 3 reprograma con la
   * espera que corresponde al intento; reintentable sin restantes o error
   * definitivo → `fallida` con `ultimo_error_codigo` (sin datos personales).
   */
  private async resolver(
    tenant: TenantActivo,
    n: NotificacionVencida,
    error: unknown,
  ): Promise<void> {
    const reintentable = !(error instanceof ErrorMensajeria) || error.reintentable;
    const codigo = error instanceof ErrorMensajeria ? error.codigo : 'ERROR_INTERNO';
    const indiceEspera = Math.min(n.intentos, ESPERAS_REINTENTO_MS.length - 1);
    const reprogramarPara =
      reintentable && n.intentos < MAX_INTENTOS
        ? new Date(Date.now() + ESPERAS_REINTENTO_MS[indiceEspera])
        : null;
    await this.runner.runSistema(tenant.id, (trx) =>
      this.repo.resolverEnvio(trx, {
        id: n.id,
        exito: false,
        errorCodigo: codigo,
        reprogramarPara,
      }),
    );
    if (!reprogramarPara) {
      this.logger.warn(`Notificación ${n.plantilla} marcada fallida: ${codigo}`);
    }
  }

  /**
   * Construye el mensaje saliente. Para los recordatorios crea antes los
   * tokens de Confirmo/Reprogramar ligados a la notificación (RN-2.15, RN-2.18):
   * 32 bytes base64url, solo el SHA-256 se persiste, vencen al inicio del turno.
   * Devuelve null cuando la fila ya no aplica (la resolución quedó hecha).
   */
  private async prepararMensaje(
    tenant: TenantActivo,
    n: NotificacionVencida,
  ): Promise<MensajeSaliente | null> {
    if (PLANTILLAS_CON_TURNO.has(n.plantilla)) {
      return this.prepararRecordatorio(tenant, n);
    }
    if (PLANTILLAS_OTP.has(n.plantilla)) {
      const codigo = typeof n.payload['codigo'] === 'string' ? n.payload['codigo'] : '';
      if (!n.destino || !codigo) return this.fallarDefinitivo(tenant, n, 'DATOS_INCOMPLETOS');
      return { tipo: 'texto', destino: n.destino, texto: textoOtp(codigo) };
    }
    if (n.plantilla === 'chatbot') {
      // Respuestas del flujo guiado encoladas por el webhook (RN-2.31, ficha §7).
      const texto = typeof n.payload['texto'] === 'string' ? n.payload['texto'] : '';
      if (!n.destino || !texto) return this.fallarDefinitivo(tenant, n, 'DATOS_INCOMPLETOS');
      return { tipo: 'texto', destino: n.destino, texto };
    }
    return this.fallarDefinitivo(tenant, n, 'PLANTILLA_DESCONOCIDA');
  }

  private async prepararRecordatorio(
    tenant: TenantActivo,
    n: NotificacionVencida,
  ): Promise<MensajeSaliente | null> {
    // RN-2.15: no se envía para turnos cancelados ni ya pasados.
    if (!n.turnoId || !n.turnoInicio || !n.turnoFin || new Date(n.turnoFin) <= new Date()) {
      return this.fallarDefinitivo(tenant, n, 'TURNO_NO_VIGENTE');
    }
    if (!n.destino) return this.fallarDefinitivo(tenant, n, 'DATOS_INCOMPLETOS');

    const ahora = new Date();
    const expiraEn = new Date(n.turnoInicio);
    const tokenConfirmar = randomBytes(32).toString('base64url');
    const tokenReprogramar = randomBytes(32).toString('base64url');
    const turnoId = n.turnoId;
    const notificacionId = n.id;

    // Los hashes se guardan antes del envío: si el mensaje llega, los botones
    // y enlaces ya resuelven (RN-2.18). Misma transacción sistema.
    const vigente = await this.runner.runSistema(tenant.id, async (trx) => {
      const turno = await this.repo.turnoBasico(trx, turnoId);
      if (!turno || turno.estado === 'cancelado' || new Date(turno.fin) <= ahora) {
        return false;
      }
      for (const [accion, token] of [
        ['confirmar', tokenConfirmar],
        ['reprogramar', tokenReprogramar],
      ] as const) {
        await this.repo.crearAccionTurno(trx, {
          turnoId,
          notificacionId,
          accion,
          tokenHash: sha256Texto(token),
          expiraEn,
        });
      }
      return true;
    });
    if (!vigente) return this.fallarDefinitivo(tenant, n, 'TURNO_NO_VIGENTE');

    const { fecha, hora } = fechaHoraEnZona(n.turnoInicio, tenant.zonaHoraria);
    const profesional = n.profesionalNombre ?? 'el profesional';
    const cuerpo =
      n.plantilla === 'recordatorio_24h'
        ? textoRecordatorio24h({ fecha, hora, profesional })
        : textoRecordatorio2h({ hora, profesional });
    const base = this.configuracion.obtener().enlacesBaseUrl;
    const texto =
      `${cuerpo}\n\n` +
      `También desde la web:\n` +
      `Confirmo: ${enlaceAccion(base, tokenConfirmar)}\n` +
      `Reprogramar: ${enlaceAccion(base, tokenReprogramar)}`;

    return {
      tipo: 'botones',
      destino: n.destino,
      texto,
      botones: [
        { id: tokenConfirmar, titulo: TITULO_BOTON_CONFIRMO },
        { id: tokenReprogramar, titulo: TITULO_BOTON_REPROGRAMAR },
      ],
    };
  }

  /** Marca la fila como fallida definitiva y devuelve null para «no enviar». */
  private async fallarDefinitivo(
    tenant: TenantActivo,
    n: NotificacionVencida,
    codigo: string,
  ): Promise<null> {
    await this.runner.runSistema(tenant.id, (trx) =>
      this.repo.resolverEnvio(trx, {
        id: n.id,
        exito: false,
        errorCodigo: codigo,
        reprogramarPara: null,
      }),
    );
    this.logger.warn(`Notificación ${n.plantilla} marcada fallida: ${codigo}`);
    return null;
  }
}
