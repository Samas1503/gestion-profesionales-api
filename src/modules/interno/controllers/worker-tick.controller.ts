import { Controller, Headers, HttpCode, Post, ServiceUnavailableException } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { timingSafeEqual } from 'node:crypto';
import { ConfiguracionService } from '../../../config/configuracion.service';
import { Publico } from '../../../common/decorators/publico.decorator';
import { ErrorDeDominio } from '../../../common/errors/error-de-dominio';
import { NotificacionesWorkerService } from '../../notificaciones/services/notificaciones-worker.service';
import { CalendarioWorkerService } from '../../integracion-calendario/services/calendario-worker.service';

/**
 * Disparo HTTP de los workers para despliegues serverless (sandbox), donde el
 * proceso no vive entre invocaciones y los `setInterval` no pueden cumplir su
 * ciclo: un cron externo llama a este endpoint una vez por minuto y los workers
 * ejecutan un ciclo completo. En un despliegue con proceso persistente no hace
 * falta — los intervalos internos ya cubren el ciclo.
 *
 * Seguridad: sin `WORKER_TICK_CLAVE` configurada el endpoint responde 404 como
 * si no existiera; con la variable, exige el header `x-worker-clave` en
 * comparación de tiempo constante. El endpoint es `@Publico()` a nivel plataforma
 * porque su credencial es propia (como el webhook de Meta): la matriz
 * endpoint×rol lo clasifica en esa categoría.
 */
@ApiExcludeController()
@Controller({ path: 'interno', version: '1' })
export class WorkerTickController {
  constructor(
    private readonly configuracion: ConfiguracionService,
    private readonly notificaciones: NotificacionesWorkerService,
    private readonly calendario: CalendarioWorkerService,
  ) {}

  @Post('worker-tick')
  @HttpCode(200)
  @Publico()
  async tick(@Headers('x-worker-clave') clave: string | undefined): Promise<{ ok: true }> {
    const esperada = this.configuracion.obtener().workerTickClave;
    if (!esperada) throw new ErrorDeDominio('NO_ENCONTRADO');
    if (
      !clave ||
      clave.length !== esperada.length ||
      !timingSafeEqual(Buffer.from(clave, 'utf8'), Buffer.from(esperada, 'utf8'))
    ) {
      throw new ErrorDeDominio('NO_AUTENTICADO');
    }
    try {
      await this.notificaciones.procesarVencidas();
      await this.calendario.procesarVencidas();
    } catch {
      // El cron externo debe distinguir un ciclo fallido para reintentar/alertar.
      throw new ServiceUnavailableException();
    }
    return { ok: true };
  }
}
