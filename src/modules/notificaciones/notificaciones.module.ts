import { Module } from '@nestjs/common';
import { UnconfiguredEmailProvider } from './providers/email-provider';
import { UnconfiguredWhatsappProvider } from './providers/whatsapp-provider';
import { NotificacionesController, WhatsappWebhookController } from './notificaciones.controller';
import { NotificacionesService } from './notificaciones.service';

@Module({
  controllers: [NotificacionesController, WhatsappWebhookController],
  providers: [NotificacionesService, UnconfiguredWhatsappProvider, UnconfiguredEmailProvider],
  exports: [UnconfiguredWhatsappProvider, UnconfiguredEmailProvider],
})
export class NotificacionesModule {}
