import { Injectable, Logger } from '@nestjs/common';
import { BotonMensaje, ProveedorMensajeria, ResultadoEnvio } from './mensajeria-provider';

export type EnvioSimulado = {
  tipo: 'texto' | 'botones';
  destino: string;
  texto: string;
  botones?: BotonMensaje[];
};

/**
 * Modo simulado (PA-2.6 / riesgo «verificación de Meta demora»): cuando las
 * variables META_WHATSAPP_* no están configuradas, este provider registra el
 * envío y lo reporta como exitoso sin llamar a Meta. Permite desarrollar y
 * probar la cola, el webhook y el chatbot de punta a punta.
 *
 * `enviados` queda en memoria a propósito: los tests inspeccionan el registro
 * inyectando este provider y los runbooks pueden verificar el simulacro en
 * logs. Nunca se persiste en base.
 */
@Injectable()
export class WhatsappSimuladoProvider implements ProveedorMensajeria {
  readonly nombre = 'simulado' as const;
  private readonly logger = new Logger(WhatsappSimuladoProvider.name);
  readonly enviados: EnvioSimulado[] = [];

  enviarTexto(destino: string, texto: string): Promise<ResultadoEnvio> {
    return this.registrar({ tipo: 'texto', destino, texto });
  }

  enviarBotones(destino: string, texto: string, botones: BotonMensaje[]): Promise<ResultadoEnvio> {
    return this.registrar({ tipo: 'botones', destino, texto, botones });
  }

  private registrar(envio: EnvioSimulado): Promise<ResultadoEnvio> {
    this.enviados.push(envio);
    // Sin destino ni contenido en el log: son datos personales.
    this.logger.log(`Envío WhatsApp simulado (${envio.tipo})`);
    return Promise.resolve({ proveedorMensajeId: `simulado-${this.enviados.length}` });
  }
}
