import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiRespuestasProblema } from '../../../common/decorators/api-respuestas-problema.decorator';
import { Idempotente } from '../../../common/decorators/idempotente.decorator';
import { RequierePermiso } from '../../../common/decorators/requiere-permiso.decorator';
import {
  CobroInscripcionDto,
  ComprobanteInternoDto,
  InscripcionCambiosDto,
  InscripcionDto,
  PaginaInscripcionesDto,
} from '../dto/convocatorias.dto';
import { PaginacionQueryDto } from '../../../common/pagination/paginacion-query.dto';
import { mapearComprobante, mapearInscripcion } from '../mappers/convocatorias.mapper';
import { ConvocatoriasService } from '../services/convocatorias.service';

@ApiTags('inscripciones')
@Controller({ path: 'inscripciones', version: '1' })
export class InscripcionesController {
  constructor(private readonly service: ConvocatoriasService) {}

  @Get('yo')
  @RequierePermiso('inscripcion.leer')
  @ApiOperation({ operationId: 'listMisInscripciones' })
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: PaginaInscripcionesDto })
  @ApiRespuestasProblema(400, 401, 403)
  async listarPropias(@Query() query: PaginacionQueryDto): Promise<PaginaInscripcionesDto> {
    const pagina = await this.service.listarInscripcionesPropias({
      limite: query.limite ?? 50,
      cursor: query.cursor,
    });
    return { datos: pagina.datos.map(mapearInscripcion), siguienteCursor: pagina.siguienteCursor };
  }

  @Get(':inscripcionId')
  @RequierePermiso('inscripcion.leer')
  @ApiOperation({ operationId: 'getInscripcion' })
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: InscripcionDto })
  @ApiRespuestasProblema(400, 401, 403, 404)
  async obtener(
    @Param('inscripcionId', ParseUUIDPipe) inscripcionId: string,
  ): Promise<InscripcionDto> {
    return mapearInscripcion(await this.service.obtenerInscripcion(inscripcionId));
  }

  @Patch(':inscripcionId')
  @RequierePermiso('inscripcion.actualizar')
  @ApiOperation({ operationId: 'updateInscripcion' })
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: InscripcionDto })
  @ApiRespuestasProblema(400, 401, 403, 404, 409)
  async actualizar(
    @Param('inscripcionId', ParseUUIDPipe) inscripcionId: string,
    @Body() body: InscripcionCambiosDto,
  ): Promise<InscripcionDto> {
    return mapearInscripcion(await this.service.actualizarInscripcion(inscripcionId, body));
  }

  @Post(':inscripcionId/cobro')
  @RequierePermiso('inscripcion.cobrar')
  @Idempotente({ requerida: true })
  @ApiOperation({ operationId: 'createCobroInscripcion' })
  @Header('Cache-Control', 'no-store')
  @ApiCreatedResponse({ type: ComprobanteInternoDto })
  @ApiRespuestasProblema(400, 401, 403, 404, 409, 428)
  async cobrar(
    @Param('inscripcionId', ParseUUIDPipe) inscripcionId: string,
    @Body() body: CobroInscripcionDto,
  ): Promise<ComprobanteInternoDto> {
    return mapearComprobante(await this.service.registrarCobro(inscripcionId, body));
  }
}
