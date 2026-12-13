import { Injectable, Logger } from '@nestjs/common';
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { ConfiguracionService } from '../../../config/configuracion.service';
import { ErrorDeDominio } from '../../../common/errors/error-de-dominio';
import { Trx } from '../../../database/db-driver';
import { TransactionRunner } from '../../../database/transaction-runner';
import { AuditoriaService } from '../../auditoria/auditoria.service';
import { TenantActivo } from '../entities/notificacion.entity';
import { fechaHoraEnZona } from '../fecha-hora';
import { NotificacionesRepository } from '../repositories/notificaciones.repository';
import { textoTurnoConfirmado, textoTurnoNoConfirmable } from '../textos';
import { ChatbotService } from './chatbot.service';

/** Forma mínima del payload de Meta (solo lo que el flujo consume). */
type MensajeMeta = {
  id?: string;
  from?: string;
  type?: string;
  text?: { body?: string };
  button?: { payload?: string };
};
type CambioMeta = {
  field?: string;
  value?: {
    messages?: MensajeMeta[];
    statuses?: { id?: string; status?: string }[];
  };
};
type CuerpoWebhookMeta = {
  object?: string;
  entry?: { id?: string; changes?: CambioMeta[] }[];
};

const PROVEEDOR = 'meta';

/** Meta envía `from` sin '+': se normaliza al E.164 guardado en los turnos. */
function telefonoE164(desde: string | undefined): string | null {
  if (!desde) return null;
  const digitos = desde.replace(/[^0-9]/g, '');
  return digitos ? `+${digitos}` : null;
}

function sha256Hex(valor: string): string {
  return createHash('sha256').update(valor).digest('hex');
}

/**
 * Webhook de Meta Cloud API (RN-2.16, RN-2.17, HU-2.11):
 * - `X-Hub-Signature-256` sobre el cuerpo CRUDO con el app secret, en
 *   comparación de tiempo constante y antes de parsear; inválida → 401.
 * - Idempotencia por id de evento en `webhook_eventos`.
 * - Botones Confirmo/Reprogramar resuelven el token de acción por su SHA-256;
 *   cualquier otro mensaje de texto alimenta el chatbot.
 * - En modo simulado (sin META_WHATSAPP_APP_SECRET) la firma no se exige:
 *   es la vía de desarrollo, documentada en el módulo.
 */
@Injectable()
export class WhatsappWebhookService {
  private readonly logger = new Logger(WhatsappWebhookService.name);
  private avisoSimulado = false;

  constructor(
    private readonly runner: TransactionRunner,
    private readonly repo: NotificacionesRepository,
    private readonly configuracion: ConfiguracionService,
    private readonly auditoria: AuditoriaService,
    private readonly chatbot: ChatbotService,
  ) {}

  /** Handshake de verificación de Meta: devuelve el challenge en texto plano. */
  async verificarHandshake(
    tenantSlug: string,
    mode: string | undefined,
    verifyToken: string | undefined,
    challenge: string | undefined,
  ): Promise<string> {
    const esperado = this.configuracion.obtener().metaWhatsappVerifyToken;
    const valido =
      !!esperado &&
      mode === 'subscribe' &&
      typeof verifyToken === 'string' &&
      verifyToken.length === esperado.length &&
      timingSafeEqual(Buffer.from(verifyToken), Buffer.from(esperado));
    if (!valido || !challenge) throw new ErrorDeDominio('SIN_PERMISO');
    const tenantId = await this.tenantIdPorSlug(tenantSlug);
    if (!tenantId) throw new ErrorDeDominio('NO_ENCONTRADO');
    return challenge;
  }

  async procesarWebhook(
    tenantSlug: string,
    cuerpoCrudo: Buffer | undefined,
    firma: string | undefined,
  ): Promise<void> {
    this.verificarFirma(cuerpoCrudo, firma);
    const cuerpo = this.parsear(cuerpoCrudo as Buffer);

    const tenantId = await this.tenantIdPorSlug(tenantSlug);
    if (!tenantId) throw new ErrorDeDominio('NO_ENCONTRADO');
    const tenant = await this.tenantActivo(tenantId, tenantSlug);

    for (const entrada of cuerpo.entry ?? []) {
      for (const cambio of entrada.changes ?? []) {
        if (cambio.field !== 'messages') continue;
        for (const estado of cambio.value?.statuses ?? []) {
          // Recibos de entrega/lectura: solo se registran para idempotencia.
          if (estado.id) {
            await this.enTransaccion(tenant.id, (trx) =>
              this.repo.registrarEventoWebhook(
                trx,
                PROVEEDOR,
                `wa_st:${estado.id}:${estado.status ?? ''}`,
              ),
            );
          }
        }
        for (const mensaje of cambio.value?.messages ?? []) {
          await this.procesarMensaje(tenant, mensaje);
        }
      }
    }
  }

  // ── Internos ─────────────────────────────────────────────────────────────

  /**
   * Firma antes de parsear (RN-2.16). En modo simulado (sin app secret) se
   * omite una sola vez con advertencia: es la vía de desarrollo sin Meta.
   */
  private verificarFirma(cuerpoCrudo: Buffer | undefined, firma: string | undefined): void {
    const secreto = this.configuracion.obtener().metaWhatsappAppSecret;
    if (!secreto) {
      // Fail-closed en producción: sin app secret no hay forma de verificar al
      // emisor y procesar eventos sin firma permitiría inyectar mensajes falsos
      // al chatbot. El modo simulado (desarrollo/test) es la única vía sin
      // verificación, igual que el handshake, que ya falla cerrado sin secretos.
      if (this.configuracion.obtener().nodeEnv === 'production') {
        throw new ErrorDeDominio('NO_AUTENTICADO');
      }
      if (!this.avisoSimulado) {
        this.avisoSimulado = true;
        this.logger.warn('Webhook WhatsApp en modo simulado: firma no verificada');
      }
      return;
    }
    if (!cuerpoCrudo || !firma || !firma.startsWith('sha256=')) {
      throw new ErrorDeDominio('NO_AUTENTICADO');
    }
    const esperada = createHmac('sha256', secreto).update(cuerpoCrudo).digest('hex');
    const recibida = firma.slice('sha256='.length);
    const valida =
      recibida.length === esperada.length &&
      timingSafeEqual(Buffer.from(recibida, 'utf8'), Buffer.from(esperada, 'utf8'));
    if (!valida) throw new ErrorDeDominio('NO_AUTENTICADO');
  }

  private parsear(cuerpoCrudo: Buffer): CuerpoWebhookMeta {
    try {
      const datos: unknown = JSON.parse(cuerpoCrudo.toString('utf8'));
      if (typeof datos !== 'object' || datos === null) throw new Error('no objeto');
      return datos as CuerpoWebhookMeta;
    } catch {
      throw new ErrorDeDominio('SOLICITUD_INVALIDA');
    }
  }

  private async tenantIdPorSlug(slug: string): Promise<string | null> {
    return this.runner.runSinTenant((trx) => this.repo.tenantIdPorSlug(trx, slug));
  }

  private async tenantActivo(tenantId: string, slug: string): Promise<TenantActivo> {
    const zonaHoraria = await this.runner.runSinTenant((trx) =>
      this.repo.zonaHorariaTenant(trx, tenantId),
    );
    return { id: tenantId, slug, zonaHoraria: zonaHoraria ?? 'America/Argentina/Jujuy' };
  }

  private enTransaccion<T>(tenantId: string, fn: (trx: Trx) => Promise<T>): Promise<T> {
    return this.runner.runSistema(tenantId, fn);
  }

  /**
   * Un mensaje entrante = un evento. La deduplicación por `webhook_eventos` y
   * el procesamiento comparten transacción: si el manejo falla, el evento no
   * queda registrado y Meta puede reintentarlo.
   */
  private async procesarMensaje(tenant: TenantActivo, mensaje: MensajeMeta): Promise<void> {
    const eventoId = mensaje.id ? `wa:${mensaje.id}` : null;
    try {
      await this.enTransaccion(tenant.id, async (trx) => {
        if (eventoId) {
          const nuevo = await this.repo.registrarEventoWebhook(trx, PROVEEDOR, eventoId);
          if (!nuevo) return; // entrega repetida del proveedor (RN-2.17)
        }
        const telefono = telefonoE164(mensaje.from);
        if (!telefono) return;
        if (mensaje.type === 'button' && typeof mensaje.button?.payload === 'string') {
          await this.procesarBoton(trx, tenant, telefono, mensaje.button.payload);
        } else if (mensaje.type === 'text' && typeof mensaje.text?.body === 'string') {
          await this.chatbot.procesarTexto(trx, tenant, telefono, mensaje.text.body);
        }
        // Otros tipos (imagen, audio, reacción…) no cambian el flujo: quedan
        // registrados para idempotencia y no se responden.
      });
    } catch (error) {
      // Un mensaje malformado no corta el lote ni rompe el 202 del webhook:
      // Meta reintentaría y la deduplicación lo absorbe.
      this.logger.warn(
        `Mensaje de webhook descartado por error de proceso: ${(error as Error).name}`,
      );
    }
  }

  /** Click de botón: el payload es el token de acción en claro (RN-2.18). */
  private async procesarBoton(
    trx: Trx,
    tenant: TenantActivo,
    telefono: string,
    tokenClaro: string,
  ): Promise<void> {
    const tokenHash = sha256Hex(tokenClaro);
    const accion = await this.repo.resolverAccion(trx, tokenHash);
    if (!accion) {
      // Token inexistente, usado o vencido: 200 sin más efectos (HU-2.11).
      return;
    }

    if (accion.accion === 'reprogramar') {
      await this.chatbot.iniciarReprogramacion(trx, tenant, telefono, accion.turnoId, tokenClaro);
      return;
    }

    // confirmar: un solo uso, idempotente (HU-2.11, actor sistema — RN-2.20).
    const consumido = await this.repo.consumirAccion(trx, tokenHash);
    if (!consumido) return;
    const confirmado = await this.repo.confirmarTurno(trx, accion.turnoId);
    if (confirmado) {
      await this.auditoria.registrar(trx, {
        accion: 'turno.confirmar',
        recursoTipo: 'turno',
        recursoId: accion.turnoId,
        detalle: { origen: 'whatsapp_webhook' },
      });
      const turno = await this.repo.turnoBasico(trx, accion.turnoId);
      const { fecha, hora } = turno
        ? fechaHoraEnZona(turno.inicio, tenant.zonaHoraria)
        : { fecha: '', hora: '' };
      await this.repo.encolar(trx, {
        turnoId: accion.turnoId,
        canal: 'whatsapp',
        plantilla: 'chatbot',
        destino: telefono,
        payload: {
          texto: textoTurnoConfirmado({
            fecha,
            hora,
            profesional: turno?.profesionalNombre ?? 'el profesional',
          }),
        },
      });
    } else {
      // El turno ya no acepta la confirmación (cancelado o ya confirmado por
      // otra vía): el token queda consumido y se avisa sin más datos.
      await this.repo.encolar(trx, {
        turnoId: accion.turnoId,
        canal: 'whatsapp',
        plantilla: 'chatbot',
        destino: telefono,
        payload: { texto: textoTurnoNoConfirmable },
      });
    }
  }
}
