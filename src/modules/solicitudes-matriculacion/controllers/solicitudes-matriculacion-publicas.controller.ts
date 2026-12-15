import { Body, Controller, Header, Param, Post, UseInterceptors } from '@nestjs/common';
import { ApiCreatedResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiRespuestasProblema } from '../../../common/decorators/api-respuestas-problema.decorator';
import { Limite } from '../../../common/decorators/limite.decorator';
import { Publico } from '../../../common/decorators/publico.decorator';
import { IdempotenciaReservaInterceptor } from '../../turnos/interceptors/idempotencia-reserva.interceptor';
import {
  SolicitudMatriculacionAltaDto,
  SolicitudMatriculacionRecibidaDto,
} from '../dto/solicitud-matriculacion.dto';
import { SolicitudesMatriculacionService } from '../services/solicitudes-matriculacion.service';

@ApiTags('solicitudes-matriculacion')
@Controller({ path: 'publico/:tenantSlug/solicitudes-matriculacion', version: '1' })
@Publico()
export class SolicitudesMatriculacionPublicasController {
  constructor(private readonly service: SolicitudesMatriculacionService) {}

  @Post()
  @Limite('formulario')
  @UseInterceptors(IdempotenciaReservaInterceptor)
  @ApiOperation({ operationId: 'createSolicitudMatriculacion' })
  @Header('Cache-Control', 'no-store')
  @ApiCreatedResponse({ type: SolicitudMatriculacionRecibidaDto })
  @ApiRespuestasProblema(400, 404, 409, 428, 429)
  async registrar(
    @Param('tenantSlug') tenantSlug: string,
    @Body() body: SolicitudMatriculacionAltaDto,
  ): Promise<SolicitudMatriculacionRecibidaDto> {
    await this.service.registrarPublica({ tenantSlug, ...body });
    return { recibida: true };
  }
}
