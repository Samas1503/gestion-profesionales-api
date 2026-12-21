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
import { AccionAuditoria } from '../../auditoria/accion-auditoria.decorator';
import {
  EliminarSugerenciaQueryDto,
  ListSugerenciasQueryDto,
  PaginaSugerenciasDto,
  SugerenciaAltaDto,
  SugerenciaDto,
  SugerenciaGestionDto,
} from '../dto/sugerencia.dto';
import { mapearSugerencia } from '../mappers/sugerencia.mapper';
import { SugerenciasService } from '../services/sugerencias.service';

@ApiTags('sugerencias')
@Controller({ path: 'sugerencias', version: '1' })
export class SugerenciasController {
  constructor(private readonly service: SugerenciasService) {}

  @Post()
  @RequierePermiso('sugerencia.registrar')
  @AccionAuditoria('sugerencia.registrar')
  @ApiOperation({ operationId: 'createSugerencia' })
  @Header('Cache-Control', 'no-store')
  @ApiCreatedResponse({ type: SugerenciaDto })
  @ApiRespuestasProblema(400, 401, 403, 429)
  async crear(
    @Body() body: SugerenciaAltaDto,
    @Res({ passthrough: true }) res: { location: (url: string) => void },
  ): Promise<SugerenciaDto> {
    const creada = await this.service.crear(body);
    res.location(`/v1/sugerencias/${creada.sugerencia.id}`);
    return mapearSugerencia(creada.sugerencia, {
      mostrarAutor: creada.mostrarAutor,
      incluirTexto: true,
    });
  }

  @Get()
  @RequierePermiso('sugerencia.leer')
  @AccionAuditoria('sugerencia.leer')
  @ApiOperation({ operationId: 'listSugerencias' })
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: PaginaSugerenciasDto })
  @ApiRespuestasProblema(400, 401, 403, 429)
  async listar(@Query() query: ListSugerenciasQueryDto): Promise<PaginaSugerenciasDto> {
    const resultado = await this.service.listar({
      estado: query.estado,
      tipo: query.tipo,
      incluirEliminados: query.incluirEliminados,
      limite: query.limite ?? 50,
      cursor: query.cursor,
    });
    return {
      datos: resultado.pagina.datos.map((s) =>
        mapearSugerencia(s, { mostrarAutor: resultado.mostrarAutor, incluirTexto: false }),
      ),
      siguienteCursor: resultado.pagina.siguienteCursor,
    };
  }

  @Get(':sugerenciaId')
  @RequierePermiso('sugerencia.leer')
  @AccionAuditoria('sugerencia.leer')
  @ApiOperation({ operationId: 'getSugerencia' })
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: SugerenciaDto })
  @ApiRespuestasProblema(400, 401, 403, 404, 429)
  async obtener(
    @Param('sugerenciaId', ParseUUIDPipe) sugerenciaId: string,
  ): Promise<SugerenciaDto> {
    const resultado = await this.service.obtener(sugerenciaId);
    return mapearSugerencia(resultado.sugerencia, {
      mostrarAutor: resultado.mostrarAutor,
      incluirTexto: true,
    });
  }

  @Patch(':sugerenciaId')
  @RequierePermiso('sugerencia.gestionar')
  @AccionAuditoria('sugerencia.gestionar')
  @ApiOperation({ operationId: 'updateSugerencia' })
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: SugerenciaDto })
  @ApiRespuestasProblema(400, 401, 403, 404, 409, 429)
  async gestionar(
    @Param('sugerenciaId', ParseUUIDPipe) sugerenciaId: string,
    @Body() body: SugerenciaGestionDto,
  ): Promise<SugerenciaDto> {
    const resultado = await this.service.gestionar(sugerenciaId, body);
    return mapearSugerencia(resultado.sugerencia, {
      mostrarAutor: resultado.mostrarAutor,
      incluirTexto: true,
    });
  }

  @Delete(':sugerenciaId')
  @HttpCode(204)
  @RequierePermiso('sugerencia.gestionar')
  @AccionAuditoria('sugerencia.eliminar')
  @ApiOperation({ operationId: 'deleteSugerencia' })
  @Header('Cache-Control', 'no-store')
  @ApiRespuestasProblema(400, 401, 403, 404, 429)
  async eliminar(
    @Param('sugerenciaId', ParseUUIDPipe) sugerenciaId: string,
    @Query() query: EliminarSugerenciaQueryDto,
  ): Promise<void> {
    await this.service.eliminar(sugerenciaId, query.motivo);
  }

  @Post(':sugerenciaId/restaurar')
  @HttpCode(200)
  @RequierePermiso('sugerencia.restaurar')
  @AccionAuditoria('sugerencia.restaurar')
  @ApiOperation({ operationId: 'restoreSugerencia' })
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: SugerenciaDto })
  @ApiRespuestasProblema(400, 401, 403, 404, 409, 429)
  async restaurar(
    @Param('sugerenciaId', ParseUUIDPipe) sugerenciaId: string,
  ): Promise<SugerenciaDto> {
    const resultado = await this.service.restaurar(sugerenciaId);
    return mapearSugerencia(resultado.sugerencia, {
      mostrarAutor: resultado.mostrarAutor,
      incluirTexto: true,
    });
  }
}
