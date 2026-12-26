import {
  Body,
  Controller,
  UseInterceptors,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiCreatedResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiRespuestasProblema } from '../../../common/decorators/api-respuestas-problema.decorator';
import { RequierePermiso } from '../../../common/decorators/requiere-permiso.decorator';
import { SesionActual } from '../../../common/decorators/sesion-actual.decorator';
import { Idempotente } from '../../../common/decorators/idempotente.decorator';
import { IdempotenciaInterceptor } from '../../../common/interceptors/idempotencia.interceptor';
import { Sesion } from '../../../common/contexto/contexto-request';
import { HistoriasService } from '../services/historias.service';
import { EncuentrosService } from '../services/encuentros.service';
import { AfeccionesService } from '../services/afecciones.service';
import {
  AfeccionesQueryDto,
  AltaAfeccionDto,
  CrearEncuentroDto,
  CrearEntradaDto,
  CrearHistoriaDto,
  EventoAfeccionAltaDto,
  HistoriaDto,
  Mapa3dQueryDto,
} from '../dto/clinica.dto';

/**
 * HU-4.2/4.3/4.5/4.7/4.8: la historia clínica pertenece al profesional tratante.
 * Otro profesional recibe el mismo 404 que un recurso inexistente (RN-4.2);
 * secretaría no alcanza el controlador (403 por permisos); sin token, 401.
 */
@ApiTags('historias-clinicas')
@Controller({ path: 'historias-clinicas', version: '1' })
@UseInterceptors(IdempotenciaInterceptor)
export class HistoriasController {
  constructor(
    private readonly historias: HistoriasService,
    private readonly encuentros: EncuentrosService,
    private readonly afecciones: AfeccionesService,
  ) {}

  @Post()
  @RequierePermiso('historia.escribir')
  @ApiOperation({ operationId: 'createHistoria' })
  @Header('Cache-Control', 'no-store')
  @ApiCreatedResponse({ type: HistoriaDto })
  @ApiRespuestasProblema(400, 401, 403, 404, 409)
  crear(@Body() body: CrearHistoriaDto, @SesionActual() sesion: Sesion) {
    return this.historias.crearHistoria(body, sesion);
  }

  @Get()
  @RequierePermiso('historia.leer')
  @ApiOperation({ operationId: 'listHistorias' })
  @Header('Cache-Control', 'no-store')
  @ApiRespuestasProblema(400, 401, 403)
  listar(
    @SesionActual() sesion: Sesion,
    @Query('limite') limite?: string,
    @Query('cursor') cursor?: string,
  ) {
    return this.historias.listarHistoriasPropias(sesion, {
      limite: Math.min(Math.max(Number(limite) || 50, 1), 200),
      cursor,
    });
  }

  @Get(':historiaId')
  @RequierePermiso('historia.leer')
  @ApiOperation({ operationId: 'getHistoria' })
  @Header('Cache-Control', 'no-store')
  @ApiRespuestasProblema(401, 403, 404)
  obtener(@Param('historiaId', ParseUUIDPipe) historiaId: string, @SesionActual() sesion: Sesion) {
    return this.historias.obtenerHistoria(historiaId, sesion);
  }

  @Post(':historiaId/entradas')
  @RequierePermiso('historia.escribir')
  @ApiOperation({ operationId: 'createEntrada' })
  @Header('Cache-Control', 'no-store')
  @ApiRespuestasProblema(400, 401, 403, 404, 422)
  crearEntrada(
    @Param('historiaId', ParseUUIDPipe) historiaId: string,
    @Body() body: CrearEntradaDto,
    @SesionActual() sesion: Sesion,
  ) {
    return this.historias.crearEntrada(historiaId, body, sesion);
  }

  @Post(':historiaId/encuentros')
  @RequierePermiso('historia.escribir')
  @ApiOperation({ operationId: 'createEncuentro' })
  @Header('Cache-Control', 'no-store')
  @ApiRespuestasProblema(400, 401, 403, 404, 422)
  crearEncuentro(
    @Param('historiaId', ParseUUIDPipe) historiaId: string,
    @Body() body: CrearEncuentroDto,
    @SesionActual() sesion: Sesion,
  ) {
    return this.encuentros.crearEncuentro(historiaId, body, sesion);
  }

  @Get(':historiaId/mapa-3d/marcas')
  @RequierePermiso('historia.leer')
  @ApiOperation({ operationId: 'listMarcasMapa3d' })
  @Header('Cache-Control', 'no-store')
  @ApiRespuestasProblema(400, 401, 403, 404)
  marcasMapa3d(
    @Param('historiaId', ParseUUIDPipe) historiaId: string,
    @Query() query: Mapa3dQueryDto,
    @SesionActual() sesion: Sesion,
  ) {
    return this.afecciones.marcasMapa3d(historiaId, query, sesion);
  }

  @Post(':historiaId/afecciones')
  @RequierePermiso('historia.escribir')
  @Idempotente({ requerida: true })
  @ApiOperation({ operationId: 'createAfeccion' })
  @Header('Cache-Control', 'no-store')
  @ApiRespuestasProblema(400, 401, 403, 404, 422, 428)
  altaAfeccion(
    @Param('historiaId', ParseUUIDPipe) historiaId: string,
    @Body() body: AltaAfeccionDto,
    @SesionActual() sesion: Sesion,
  ) {
    return this.afecciones.alta(historiaId, body, sesion);
  }

  /** RN-4A.20 y anexo A §8: la ruta estática /resumen se declara antes que el
   * patrón dinámico /{afeccionId} para que no la capture. */
  @Get(':historiaId/afecciones/resumen')
  @RequierePermiso('historia.leer')
  @ApiOperation({ operationId: 'getAfeccionesResumen' })
  @Header('Cache-Control', 'no-store')
  @ApiRespuestasProblema(401, 403, 404)
  resumenAfecciones(
    @Param('historiaId', ParseUUIDPipe) historiaId: string,
    @SesionActual() sesion: Sesion,
  ) {
    return this.afecciones.resumen(historiaId, sesion);
  }

  @Get(':historiaId/afecciones/:afeccionId')
  @RequierePermiso('historia.leer')
  @ApiOperation({ operationId: 'getAfeccion' })
  @Header('Cache-Control', 'no-store')
  @ApiRespuestasProblema(401, 403, 404)
  detalleAfeccion(
    @Param('historiaId', ParseUUIDPipe) historiaId: string,
    @Param('afeccionId', ParseUUIDPipe) afeccionId: string,
    @SesionActual() sesion: Sesion,
  ) {
    return this.afecciones.obtenerAfeccion(historiaId, afeccionId, sesion);
  }

  @Get(':historiaId/afecciones')
  @RequierePermiso('historia.leer')
  @ApiOperation({ operationId: 'listAfecciones' })
  @Header('Cache-Control', 'no-store')
  @ApiRespuestasProblema(400, 401, 403, 404)
  listarAfecciones(
    @Param('historiaId', ParseUUIDPipe) historiaId: string,
    @Query() query: AfeccionesQueryDto,
    @SesionActual() sesion: Sesion,
  ) {
    return this.afecciones.listar(historiaId, query, sesion);
  }

  @Post(':historiaId/afecciones/:afeccionId/eventos')
  @RequierePermiso('historia.escribir')
  @ApiOperation({ operationId: 'createAfeccionEvento' })
  @Header('Cache-Control', 'no-store')
  @ApiRespuestasProblema(400, 401, 403, 404, 422)
  eventoAfeccion(
    @Param('historiaId', ParseUUIDPipe) historiaId: string,
    @Param('afeccionId', ParseUUIDPipe) afeccionId: string,
    @Body() body: EventoAfeccionAltaDto,
    @SesionActual() sesion: Sesion,
  ) {
    return this.afecciones.evento(historiaId, afeccionId, body, sesion);
  }
}
