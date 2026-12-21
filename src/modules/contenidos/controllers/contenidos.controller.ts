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
  ContenidoAltaDto,
  ContenidoCambiosDto,
  ContenidoDto,
  PaginaContenidosDto,
} from '../dto/contenido.dto';
import { EliminarContenidoQueryDto, ListarContenidosQueryDto } from '../dto/contenido-query.dto';
import { mapearContenido } from '../mappers/contenido.mapper';
import { ContenidosService } from '../services/contenidos.service';

@ApiTags('contenidos')
@Controller({ path: 'contenidos', version: '1' })
export class ContenidosController {
  constructor(private readonly service: ContenidosService) {}

  @Get()
  @RequierePermiso('contenido.leer')
  @ApiOperation({ operationId: 'listContenidos' })
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: PaginaContenidosDto })
  @ApiRespuestasProblema(400, 401, 403)
  async listar(@Query() query: ListarContenidosQueryDto): Promise<PaginaContenidosDto> {
    const pagina = await this.service.listar({
      tipo: query.tipo,
      publicado: query.publicado,
      incluirEliminados: query.incluirEliminados,
      limite: query.limite ?? 50,
      cursor: query.cursor,
    });
    return {
      datos: pagina.datos.map(mapearContenido),
      siguienteCursor: pagina.siguienteCursor,
    };
  }

  @Post()
  @RequierePermiso('contenido.crear')
  @ApiOperation({ operationId: 'createContenido' })
  @Header('Cache-Control', 'no-store')
  @ApiCreatedResponse({ type: ContenidoDto })
  @ApiRespuestasProblema(400, 401, 403)
  async crear(
    @Body() body: ContenidoAltaDto,
    @Res({ passthrough: true }) res: { location: (url: string) => void },
  ): Promise<ContenidoDto> {
    const creado = await this.service.crear(body);
    res.location(`/v1/contenidos/${creado.id}`);
    return mapearContenido(creado);
  }

  @Get(':contenidoId')
  @RequierePermiso('contenido.leer')
  @ApiOperation({ operationId: 'getContenido' })
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: ContenidoDto })
  @ApiRespuestasProblema(400, 401, 403, 404)
  async obtener(@Param('contenidoId', ParseUUIDPipe) contenidoId: string): Promise<ContenidoDto> {
    return mapearContenido(await this.service.obtener(contenidoId));
  }

  @Patch(':contenidoId')
  @RequierePermiso('contenido.actualizar')
  @ApiOperation({ operationId: 'updateContenido' })
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: ContenidoDto })
  @ApiRespuestasProblema(400, 401, 403, 404)
  async actualizar(
    @Param('contenidoId', ParseUUIDPipe) contenidoId: string,
    @Body() body: ContenidoCambiosDto,
  ): Promise<ContenidoDto> {
    return mapearContenido(await this.service.actualizar(contenidoId, body));
  }

  @Delete(':contenidoId')
  @HttpCode(204)
  @RequierePermiso('contenido.eliminar')
  @ApiOperation({ operationId: 'deleteContenido' })
  @Header('Cache-Control', 'no-store')
  @ApiRespuestasProblema(400, 401, 403, 404)
  async eliminar(
    @Param('contenidoId', ParseUUIDPipe) contenidoId: string,
    @Query() query: EliminarContenidoQueryDto,
  ): Promise<void> {
    await this.service.eliminar(contenidoId, query.motivo);
  }

  @Post(':contenidoId/restaurar')
  @HttpCode(200)
  @RequierePermiso('contenido.restaurar')
  @ApiOperation({ operationId: 'restoreContenido' })
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: ContenidoDto })
  @ApiRespuestasProblema(400, 401, 403, 404, 409)
  async restaurar(@Param('contenidoId', ParseUUIDPipe) contenidoId: string): Promise<ContenidoDto> {
    return mapearContenido(await this.service.restaurar(contenidoId));
  }
}
