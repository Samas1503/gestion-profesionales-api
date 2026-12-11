import { Controller, Get, Header, Query } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiRespuestasProblema } from '../../../common/decorators/api-respuestas-problema.decorator';
import { RequierePermiso } from '../../../common/decorators/requiere-permiso.decorator';
import { EstadisticasDto, EstadisticasQueryDto } from '../dto/estadisticas.dto';
import { EstadisticasService } from '../services/estadisticas.service';

/**
 * Tablero del panel institucional: un solo endpoint, bloques con compuerta
 * por permiso de base. Nunca cacheable (métricas del tenant, RN-0.37).
 */
@ApiTags('estadisticas')
@Controller({ path: 'estadisticas', version: '1' })
export class EstadisticasController {
  constructor(private readonly service: EstadisticasService) {}

  @Get()
  @RequierePermiso('estadistica.leer')
  @ApiOperation({
    operationId: 'getEstadisticas',
    summary: 'Estadísticas del tenant; cada bloque exige su permiso de base o sale en null',
  })
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: EstadisticasDto })
  @ApiRespuestasProblema(400, 401, 403)
  async obtener(@Query() query: EstadisticasQueryDto): Promise<EstadisticasDto> {
    return this.service.obtener(query.anio);
  }
}
