import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import {
  ApiBody,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { ApiRespuestasProblema } from '../../../common/decorators/api-respuestas-problema.decorator';
import { Idempotente } from '../../../common/decorators/idempotente.decorator';
import { RequierePermiso } from '../../../common/decorators/requiere-permiso.decorator';
import {
  AsignarDisertantesDto,
  ConvocatoriaDto,
  ConvocatoriaUpsertDto,
  DisertanteAsignadoDto,
  InscripcionDto,
  InscripcionManualDto,
  ListarInscripcionesQueryDto,
  PaginaInscripcionesDto,
  ResumenInscripcionesDto,
} from '../dto/convocatorias.dto';
import {
  mapearConvocatoria,
  mapearDisertanteAsignado,
  mapearInscripcion,
  mapearResumenInscripciones,
} from '../mappers/convocatorias.mapper';
import { ConvocatoriasService } from '../services/convocatorias.service';

@ApiTags('convocatorias')
@Controller({ path: 'contenidos/:contenidoId', version: '1' })
export class ConvocatoriasController {
  constructor(private readonly service: ConvocatoriasService) {}

  @Put('convocatoria')
  @RequierePermiso('convocatoria.actualizar')
  @ApiOperation({ operationId: 'putConvocatoriaCurso' })
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: ConvocatoriaDto })
  @ApiRespuestasProblema(400, 401, 403, 404, 422)
  async guardar(
    @Param('contenidoId', ParseUUIDPipe) contenidoId: string,
    @Body() body: ConvocatoriaUpsertDto,
  ): Promise<ConvocatoriaDto> {
    return mapearConvocatoria(await this.service.guardarConvocatoria(contenidoId, body));
  }

  @Get('convocatoria')
  @RequierePermiso('convocatoria.leer')
  @ApiOperation({ operationId: 'getConvocatoriaCurso' })
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: ConvocatoriaDto })
  @ApiRespuestasProblema(400, 401, 403, 404)
  async obtener(
    @Param('contenidoId', ParseUUIDPipe) contenidoId: string,
  ): Promise<ConvocatoriaDto> {
    return mapearConvocatoria(await this.service.obtenerConvocatoria(contenidoId));
  }

  @Put('disertantes')
  @RequierePermiso('disertante.actualizar')
  @ApiOperation({ operationId: 'putDisertantesContenido' })
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: [DisertanteAsignadoDto] })
  @ApiRespuestasProblema(400, 401, 403, 404, 422)
  async asignarDisertantes(
    @Param('contenidoId', ParseUUIDPipe) contenidoId: string,
    @Body() body: AsignarDisertantesDto,
  ): Promise<DisertanteAsignadoDto[]> {
    const asignados = await this.service.asignarDisertantes(contenidoId, body);
    return asignados.map(mapearDisertanteAsignado);
  }

  @Post('inscripciones')
  @RequierePermiso('inscripcion.crear')
  @Idempotente({ requerida: true })
  @ApiOperation({ operationId: 'createInscripcionManual' })
  @Header('Cache-Control', 'no-store')
  @ApiCreatedResponse({ type: InscripcionDto })
  @ApiRespuestasProblema(400, 401, 403, 404, 409, 422, 428)
  async inscribirManual(
    @Param('contenidoId', ParseUUIDPipe) contenidoId: string,
    @Body() body: InscripcionManualDto,
  ): Promise<InscripcionDto> {
    return mapearInscripcion(await this.service.inscribirManual(contenidoId, body));
  }

  @Post('inscripciones/yo')
  @RequierePermiso('inscripcion.crear')
  @Idempotente({ requerida: true })
  @ApiOperation({ operationId: 'createAutoinscripcionCurso' })
  @ApiBody({ required: false, schema: { type: 'object', additionalProperties: false } })
  @Header('Cache-Control', 'no-store')
  @ApiCreatedResponse({ type: InscripcionDto })
  @ApiRespuestasProblema(400, 401, 403, 404, 409, 422, 428)
  async autoinscribir(
    @Param('contenidoId', ParseUUIDPipe) contenidoId: string,
  ): Promise<InscripcionDto> {
    return mapearInscripcion(await this.service.autoinscribir(contenidoId));
  }

  @Get('inscripciones')
  @RequierePermiso('inscripcion.leer')
  @ApiOperation({ operationId: 'listInscripcionesCurso' })
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: PaginaInscripcionesDto })
  @ApiRespuestasProblema(400, 401, 403, 404)
  async listarInscripciones(
    @Param('contenidoId', ParseUUIDPipe) contenidoId: string,
    @Query() query: ListarInscripcionesQueryDto,
  ): Promise<PaginaInscripcionesDto> {
    const pagina = await this.service.listarInscripcionesDeContenido(contenidoId, {
      estado: query.estado,
      limite: query.limite ?? 50,
      cursor: query.cursor,
    });
    return { datos: pagina.datos.map(mapearInscripcion), siguienteCursor: pagina.siguienteCursor };
  }

  @Get('inscripciones/resumen')
  @RequierePermiso('inscripcion.leer')
  @ApiOperation({ operationId: 'getResumenInscripcionesCurso' })
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: ResumenInscripcionesDto })
  @ApiRespuestasProblema(400, 401, 403, 404)
  async resumenInscripciones(
    @Param('contenidoId', ParseUUIDPipe) contenidoId: string,
  ): Promise<ResumenInscripcionesDto> {
    return mapearResumenInscripciones(await this.service.resumenInscripciones(contenidoId));
  }
}
