import { Injectable, Logger } from '@nestjs/common';
import { ConfiguracionService } from '../../../config/configuracion.service';
import {
  BotonMensaje,
  ErrorMensajeria,
  ProveedorMensajeria,
  ResultadoEnvio,
} from './mensajeria-provider';

const API_BASE = 'https://graph.facebook.com/v21.0';
const TIMEOUT_MS = 10_000;

/** La API de Meta toma el número sin '+' ni otros caracteres. */
function numeroParaMeta(destino: string): string {
  return destino.replace(/[^0-9]/g, '');
}

type ErrorMetaJson = {
  error?: { code?: number; message?: string; error_subcode?: number };
};

/**
 * Meta Cloud API (RN-2.16, PA-2.6). Envío de texto y de mensajes
 * interactivos con botones de respuesta rápida a graph.facebook.com, con el
 * `fetch` global de Node (sin dependencias nuevas). Timeout de 10 s.
 *
 * Clasificación de errores para la cola de reintentos:
 * - definitivo: status 4xx (salvo 429): plantilla, destino o credencial mal
 *   configurada no se arreglan reintentando;
 * - reintentable: 429, 5xx, error de red y timeout.
 *
 * Nunca se loguea el cuerpo del proveedor ni el destino: solo status y código.
 */
@Injectable()
export class MetaWhatsAppProvider implements ProveedorMensajeria {
  readonly nombre = 'meta' as const;
  private readonly logger = new Logger(MetaWhatsAppProvider.name);

  constructor(private readonly configuracion: ConfiguracionService) {}

  private credenciales(): { token: string; phoneNumberId: string } {
    const c = this.configuracion.obtener();
    if (!c.metaWhatsappToken || !c.metaWhatsappPhoneNumberId) {
      // El módulo solo instancia este provider con las cuatro variables Meta
      // configuradas; llegar acá es un error de cableado, no un envío fallido.
      throw new Error('MetaWhatsAppProvider sin credenciales configuradas');
    }
    return { token: c.metaWhatsappToken, phoneNumberId: c.metaWhatsappPhoneNumberId };
  }

  async enviarTexto(destino: string, texto: string): Promise<ResultadoEnvio> {
    return this.enviar({
      messaging_product: 'whatsapp',
      to: numeroParaMeta(destino),
      type: 'text',
      text: { body: texto },
    });
  }

  async enviarBotones(
    destino: string,
    texto: string,
    botones: BotonMensaje[],
  ): Promise<ResultadoEnvio> {
    if (!botones.length || botones.length > 3) {
      throw new Error('Los mensajes interactivos de Meta admiten entre 1 y 3 botones');
    }
    return this.enviar({
      messaging_product: 'whatsapp',
      to: numeroParaMeta(destino),
      type: 'interactive',
      interactive: {
        type: 'button',
        body: { text: texto },
        action: {
          buttons: botones.map((b) => ({
            type: 'reply',
            reply: { id: b.id.slice(0, 256), title: b.titulo.slice(0, 20) },
          })),
        },
      },
    });
  }

  private async enviar(cuerpo: Record<string, unknown>): Promise<ResultadoEnvio> {
    const { token, phoneNumberId } = this.credenciales();
    const controlador = new AbortController();
    const timeout = setTimeout(() => controlador.abort(), TIMEOUT_MS);
    let respuesta: Response;
    try {
      respuesta = await fetch(`${API_BASE}/${phoneNumberId}/messages`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(cuerpo),
        signal: controlador.signal,
      });
    } catch (error) {
      const abortado = error instanceof Error && error.name === 'AbortError';
      throw new ErrorMensajeria(
        abortado ? 'Timeout llamando a Meta' : 'Error de red llamando a Meta',
        true,
        abortado ? 'META_TIMEOUT' : 'META_RED',
      );
    } finally {
      clearTimeout(timeout);
    }

    if (!respuesta.ok) {
      const meta = await this.leerCodigoMeta(respuesta);
      const reintentable = respuesta.status === 429 || respuesta.status >= 500;
      this.logger.warn(
        `Envío a Meta rechazado: status=${respuesta.status} codigo=${meta ?? 'sin_codigo'}`,
      );
      throw new ErrorMensajeria(
        `Meta respondió ${respuesta.status}`,
        reintentable,
        meta ? `META_${respuesta.status}_${meta}` : `META_${respuesta.status}`,
      );
    }

    const datos = (await respuesta.json().catch(() => null)) as {
      messages?: { id?: string }[];
    } | null;
    return { proveedorMensajeId: datos?.messages?.[0]?.id ?? null };
  }

  /** Solo el código numérico de Meta; el mensaje puede traer datos del request. */
  private async leerCodigoMeta(respuesta: Response): Promise<number | null> {
    try {
      const cuerpo = (await respuesta.json()) as ErrorMetaJson;
      return typeof cuerpo.error?.code === 'number' ? cuerpo.error.code : null;
    } catch {
      return null;
    }
  }
}
