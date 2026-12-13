/**
 * Token de inyección del proveedor de mensajería de WhatsApp (ADR 0005).
 * En producción es `MetaWhatsAppProvider`; sin credenciales Meta el módulo
 * inyecta `WhatsappSimuladoProvider` (modo simulado: registra y no envía).
 * En tests se reemplaza con `overrideProvider(PROVEEDOR_MENSAJERIA)`.
 */
export const PROVEEDOR_MENSAJERIA = Symbol('PROVEEDOR_MENSAJERIA');

/** Botón de respuesta rápida de Meta: el `id` viaja como `button.payload` del webhook. */
export type BotonMensaje = {
  /** Identificador opaco (máx. 256 chars). En recordatorios es el token de acción en claro. */
  id: string;
  /** Texto visible del botón (máx. 20 chars en Meta). */
  titulo: string;
};

export type ResultadoEnvio = {
  /** Id del mensaje en el proveedor; null en modo simulado. */
  proveedorMensajeId: string | null;
};

/**
 * Error de envío clasificado para la cola (RN-2.15):
 * - `reintentable: false` → 4xx de plantilla/destino/credenciales: la fila queda `fallida`.
 * - `reintentable: true` → 429, 5xx, red o timeout: reprograma con espera creciente.
 * `codigo` es un identificador corto sin datos personales que se persiste en
 * `ultimo_error_codigo`; nunca incluye teléfono, tokens ni cuerpo del proveedor.
 */
export class ErrorMensajeria extends Error {
  constructor(
    message: string,
    readonly reintentable: boolean,
    readonly codigo: string,
  ) {
    super(message);
    this.name = 'ErrorMensajeria';
  }
}

/**
 * Contrato del canal de WhatsApp. Las respuestas del chatbot y los
 * recordatorios salen por esta interfaz; el worker nunca conoce al proveedor
 * concreto. `destino` es E.164 (`+549...`); cada implementación lo adapta.
 */
export interface ProveedorMensajeria {
  readonly nombre: 'meta' | 'simulado';
  enviarTexto(destino: string, texto: string): Promise<ResultadoEnvio>;
  enviarBotones(destino: string, texto: string, botones: BotonMensaje[]): Promise<ResultadoEnvio>;
}
