import { Controller, Get, NotImplementedException, Post } from '@nestjs/common';
import { NotificacionesService } from './notificaciones.service';

@Controller({ path: 'notificaciones', version: '1' })
export class NotificacionesController {
  constructor(private readonly notificaciones: NotificacionesService) {}

  @Get()
  programar(): never {
    return this.notificaciones.programar();
  }
}

@Controller({ path: 'webhooks/whatsapp', version: '1' })
export class WhatsappWebhookController {
  @Post()
  recibir(): never {
    // TODO(etapa-2): validar la firma del proveedor y enrutar Confirmo / Reprogramar.
    // El procesamiento tiene que ser idempotente.
    throw new NotImplementedException('webhooks.whatsapp');
  }
}
