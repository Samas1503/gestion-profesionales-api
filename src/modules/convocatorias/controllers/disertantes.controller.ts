import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiRespuestasProblema } from '../../../common/decorators/api-respuestas-problema.decorator';
import { RequierePermiso } from '../../../common/decorators/requiere-permiso.decorator';
import {
  DisertanteAltaDto,
  DisertanteCambiosDto,
  DisertanteDto,
  EliminarDisertanteQueryDto,
  PaginaDisertantesDto,
} from '../dto/convocatorias.dto';
import { PaginacionQueryDto } from '../../../common/pagination/paginacion-query.dto';
import { mapearDisertante } from '../mappers/convocatorias.mapper';
import { ConvocatoriasService } from '../services/convocatorias.service';

@ApiTags('disertantes')
@Controller({ path: 'disertantes', version: '1' })
export class DisertantesController {
  constructor(private readonly service: ConvocatoriasService) {}

  @Get()
  @RequierePermiso('disertante.leer')
  @ApiOperation({ operationId: 'listDisertantes' })
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: PaginaDisertantesDto })
  @ApiRespuestasProblema(400, 401, 403)
  async listar(@Query() query: PaginacionQueryDto): Promise<PaginaDisertantesDto> {
    const pagina = await this.service.listarDisertantes({
      limite: query.limite ?? 50,
      cursor: query.cursor,
    });
    return { datos: pagina.datos.map(mapearDisertante), siguienteCursor: pagina.siguienteCursor };
  }

  @Post()
  @RequierePermiso('disertante.crear')
  @ApiOperation({ operationId: 'createDisertante' })
  @Header('Cache-Control', 'no-store')
  @ApiCreatedResponse({ type: DisertanteDto })
  @ApiRespuestasProblema(400, 401, 403, 422)
  async crear(
    @Body() body: DisertanteAltaDto,
    @Res({ passthrough: true }) res: { location: (url: string) => void },
  ): Promise<DisertanteDto> {
    const creado = await this.service.crearDisertante(body);
    res.location(`/v1/disertantes/${creado.id}`);
    return mapearDisertante(creado);
  }

  @Get(':disertanteId')
  @RequierePermiso('disertante.leer')
  @ApiOperation({ operationId: 'getDisertante' })
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: DisertanteDto })
  @ApiRespuestasProblema(400, 401, 403, 404)
  async obtener(
    @Param('disertanteId', ParseUUIDPipe) disertanteId: string,
  ): Promise<DisertanteDto> {
    return mapearDisertante(await this.service.obtenerDisertante(disertanteId));
  }

  @Patch(':disertanteId')
  @RequierePermiso('disertante.actualizar')
  @ApiOperation({ operationId: 'updateDisertante' })
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: DisertanteDto })
  @ApiRespuestasProblema(400, 401, 403, 404, 422)
  async actualizar(
    @Param('disertanteId', ParseUUIDPipe) disertanteId: string,
    @Body() body: DisertanteCambiosDto,
  ): Promise<DisertanteDto> {
    return mapearDisertante(await this.service.actualizarDisertante(disertanteId, body));
  }

  @Delete(':disertanteId')
  @HttpCode(204)
  @RequierePermiso('disertante.eliminar')
  @ApiOperation({ operationId: 'deleteDisertante' })
  @Header('Cache-Control', 'no-store')
  @ApiRespuestasProblema(400, 401, 403, 404)
  async eliminar(
    @Param('disertanteId', ParseUUIDPipe) disertanteId: string,
    @Query() query: EliminarDisertanteQueryDto,
  ): Promise<void> {
    await this.service.eliminarDisertante(disertanteId, query.motivo);
  }
}
