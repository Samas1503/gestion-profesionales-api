import { Controller, Get, Header, Query } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiRespuestasProblema } from '../../../common/decorators/api-respuestas-problema.decorator';
import { RequierePermiso } from '../../../common/decorators/requiere-permiso.decorator';
import {
  PaginaProfesionalDocumentacionPendienteDto,
  PanelDocumentacionFaltanteQueryDto,
  PanelResumenDto,
} from '../dto/panel.dto';
import { mapearDocumentacionPendiente, mapearPanelResumen } from '../mappers/panel.mapper';
import { PanelService } from '../services/panel.service';

@ApiTags('panel')
@Controller({ path: 'panel', version: '1' })
export class PanelController {
  constructor(private readonly service: PanelService) {}

  @Get('resumen')
  @RequierePermiso('panel.leer')
  @ApiOperation({ operationId: 'getPanelResumen' })
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: PanelResumenDto })
  @ApiRespuestasProblema(400, 401, 403, 429)
  async resumen(): Promise<PanelResumenDto> {
    return mapearPanelResumen(await this.service.resumen());
  }

  @Get('documentacion-faltante')
  @RequierePermiso('panel.leer')
  @ApiOperation({ operationId: 'listPanelDocumentacionFaltante' })
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: PaginaProfesionalDocumentacionPendienteDto })
  @ApiRespuestasProblema(400, 401, 403, 429)
  async documentacionFaltante(
    @Query() query: PanelDocumentacionFaltanteQueryDto,
  ): Promise<PaginaProfesionalDocumentacionPendienteDto> {
    const pagina = await this.service.documentacionFaltante({
      estadoHabilitacion: query.estadoHabilitacion,
      limite: query.limite ?? 50,
      cursor: query.cursor,
    });
    return {
      datos: pagina.datos.map(mapearDocumentacionPendiente),
      siguienteCursor: pagina.siguienteCursor,
    };
  }
}
