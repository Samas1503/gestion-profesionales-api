import { Controller, MessageEvent, Param, Query, Sse } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Observable } from 'rxjs';
import { ApiRespuestasProblema } from '../../../common/decorators/api-respuestas-problema.decorator';
import { Limite } from '../../../common/decorators/limite.decorator';
import { Publico } from '../../../common/decorators/publico.decorator';
import { EventosDisponibilidadQueryDto } from '../dto/eventos-disponibilidad-query.dto';
import { DisponibilidadEventosService } from '../services/disponibilidad-eventos.service';

/**
 * HU-2.20: stream SSE de cambios de ocupación. Emite `{profesionalId, fecha}`
 * por cada fecha cuyos huecos libres cambiaron (sondeo ~5 s sobre la función
 * `disponibilidad`, sin LISTEN/NOTIFY) y un comentario heartbeat ~30 s. El
 * evento solo avisa que cambió: la vista vuelve a pedir el REST habitual.
 */
@ApiTags('portal-paciente')
@Controller({ path: 'publico/:tenantSlug/turnos/disponibilidad', version: '1' })
@Publico()
export class DisponibilidadEventosController {
  constructor(private readonly service: DisponibilidadEventosService) {}

  @Sse('eventos')
  @Limite('publico')
  @ApiOperation({ operationId: 'portalPacienteEventosDisponibilidad' })
  @ApiRespuestasProblema(400, 404, 429)
  eventos(
    @Param('tenantSlug') tenantSlug: string,
    @Query() query: EventosDisponibilidadQueryDto,
  ): Promise<Observable<MessageEvent>> {
    return this.service.stream({ tenantSlug, profesionalId: query.profesionalId });
  }
}
