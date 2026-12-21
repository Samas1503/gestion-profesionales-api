import { Module } from '@nestjs/common';
import { ConfiguracionService } from '../../config/configuracion.service';
import { NotificacionesController, WhatsappWebhookController } from './notificaciones.controller';
import { PROVEEDOR_MENSAJERIA, ProveedorMensajeria } from './providers/mensajeria-provider';
import { MetaWhatsAppProvider } from './providers/meta-whatsapp.provider';
import { WhatsappSimuladoProvider } from './providers/whatsapp-simulado.provider';
import { NotificacionesRepository } from './repositories/notificaciones.repository';
import { ChatbotService } from './services/chatbot.service';
import { NotificacionesService } from './services/notificaciones.service';
import { NotificacionesWorkerService } from './services/notificaciones-worker.service';
import { WhatsappWebhookService } from './services/whatsapp-webhook.service';

/**
 * Elección del canal por configuración (exportada: la suite de tests la
 * ejercita directamente sin levantar la app).
 */
export function proveedorMensajeriaFactory(config: ConfiguracionService): ProveedorMensajeria {
  const c = config.obtener();
  if (c.metaWhatsappToken && c.metaWhatsappPhoneNumberId) {
    return new MetaWhatsAppProvider(config);
  }
  return new WhatsappSimuladoProvider();
}

/**
 * Frente B de la agenda de turnos (etapa 2): cola de notificaciones por
 * WhatsApp (worker + reintentos 5 m/30 m/2 h), webhook firmado de Meta
 * (Confirmo/Reprogramar) y el chatbot guiado de reserva/gestión.
 *
 * `PROVEEDOR_MENSAJERIA` se resuelve por configuración: Meta Cloud API con
 * credenciales completas; si faltan → `WhatsappSimuladoProvider` (modo
 * simulado, PA-2.6 — la verificación de Meta puede demorar). En tests se
 * reemplaza con `overrideProvider(PROVEEDOR_MENSAJERIA)`.
 */
@Module({
  controllers: [NotificacionesController, WhatsappWebhookController],
  providers: [
    NotificacionesRepository,
    NotificacionesService,
    NotificacionesWorkerService,
    WhatsappWebhookService,
    ChatbotService,
    {
      provide: PROVEEDOR_MENSAJERIA,
      inject: [ConfiguracionService],
      useFactory: proveedorMensajeriaFactory,
    },
  ],
  // El worker y el provider salen para que los tests los invocan/mockean.
  exports: [PROVEEDOR_MENSAJERIA, NotificacionesWorkerService],
})
export class NotificacionesModule {}
