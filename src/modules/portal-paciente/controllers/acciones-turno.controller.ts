import { Body, Controller, HttpCode, Param, Post, UseFilters } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiRespuestasProblema } from '../../../common/decorators/api-respuestas-problema.decorator';
import { Limite } from '../../../common/decorators/limite.decorator';
import { Publico } from '../../../common/decorators/publico.decorator';
import { AccionTurnoDto } from '../dto/accion-turno.dto';
import { AccionTurnoResultadoDto } from '../dto/respuestas.dto';
import { ErroresPortalFilter } from '../errors/errores-portal.filter';
import { mapearAccion } from '../mappers/portal-paciente.mapper';
import { AccionesTurnoService } from '../services/acciones-turno.service';

/**
 * HU-2.18/2.19: enlaces firmados que viajan en las notificaciones. Un token de
 * un solo uso (hash en base): 'confirmar' aplica siempre; 'reprogramar' sin
 * cuerpo devuelve el estado actual + profesionalId para pedir disponibilidad, y
 * con {inicio, fin} intenta la reprogramación. Re-abrir un token consumido da
 * 200 con el estado resultante; inexistente o vencido da el mismo 404.
 */
@ApiTags('portal-paciente')
@Controller({ path: 'publico/:tenantSlug/turnos/acciones', version: '1' })
@Publico()
@UseFilters(ErroresPortalFilter)
export class AccionesTurnoController {
  constructor(private readonly service: AccionesTurnoService) {}

  @Post(':token')
  @HttpCode(200)
  @Limite('publico')
  @ApiOperation({ operationId: 'portalPacienteAccion' })
  @ApiOkResponse({ type: AccionTurnoResultadoDto })
  @ApiRespuestasProblema(400, 404, 409, 422, 429)
  async resolver(
    @Param('tenantSlug') tenantSlug: string,
    @Param('token') token: string,
    @Body() dto: AccionTurnoDto,
  ): Promise<AccionTurnoResultadoDto> {
    return mapearAccion(
      await this.service.resolver({
        tenantSlug,
        token,
        inicio: dto.inicio,
        fin: dto.fin,
      }),
    );
  }
}
