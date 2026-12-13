import { Module } from '@nestjs/common';
import { NotificacionesModule } from '../notificaciones/notificaciones.module';
import { IntegracionCalendarioModule } from '../integracion-calendario/integracion-calendario.module';
import { WorkerTickController } from './controllers/worker-tick.controller';

/**
 * Endpoints internos de operación del sandbox serverless (etapa de despliegue):
 * disparo HTTP de workers por cron externo. No expone nada en el OpenAPI
 * documentado (`@ApiExcludeController`): es superficie operativa, no contrato.
 */
@Module({
  imports: [NotificacionesModule, IntegracionCalendarioModule],
  controllers: [WorkerTickController],
})
export class InternoModule {}
