import { Body, Controller, Get, Header, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiRespuestasProblema } from '../../../common/decorators/api-respuestas-problema.decorator';
import { Idempotente } from '../../../common/decorators/idempotente.decorator';
import { RequierePermiso } from '../../../common/decorators/requiere-permiso.decorator';
import { PaginacionQueryDto } from '../../../common/pagination/paginacion-query.dto';
import {
  DeclaracionJuradaDto,
  DeclaracionJuradaPresentacionDto,
  DeclaracionJuradaTextoAltaDto,
  DeclaracionJuradaTextoDto,
  DeclaracionesJuradasQueryDto,
  PaginaDeclaracionJuradaTextosDto,
  PaginaDeclaracionesJuradasDto,
} from '../dto/declaracion-jurada.dto';
import { mapearDeclaracion, mapearTexto } from '../mappers/declaracion-jurada.mapper';
import { DeclaracionesJuradasService } from '../services/declaraciones-juradas.service';

@ApiTags('declaraciones-juradas')
@Controller({ path: 'declaraciones-juradas', version: '1' })
export class DeclaracionesJuradasController {
  constructor(private readonly service: DeclaracionesJuradasService) {}

  // Las rutas estáticas van antes que la parametrizada para no chocar con :id.

  @Get('texto')
  @RequierePermiso('declaracion_jurada_texto.leer')
  @ApiOperation({ operationId: 'getTextoVigenteDeclaracionJurada' })
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: DeclaracionJuradaTextoDto })
  @ApiRespuestasProblema(401, 403, 422)
  async textoVigente(): Promise<DeclaracionJuradaTextoDto> {
    return mapearTexto(await this.service.obtenerTextoVigente());
  }

  @Get('textos')
  @RequierePermiso('declaracion_jurada_texto.gestionar')
  @ApiOperation({ operationId: 'listTextosDeclaracionJurada' })
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: PaginaDeclaracionJuradaTextosDto })
  @ApiRespuestasProblema(400, 401, 403)
  async listarTextos(
    @Query() query: PaginacionQueryDto,
  ): Promise<PaginaDeclaracionJuradaTextosDto> {
    const pagina = await this.service.listarTextos({
      limite: query.limite ?? 50,
      cursor: query.cursor,
    });
    return { datos: pagina.datos.map(mapearTexto), siguienteCursor: pagina.siguienteCursor };
  }

  @Post('textos')
  @RequierePermiso('declaracion_jurada_texto.gestionar')
  @Idempotente({ requerida: true })
  @ApiOperation({ operationId: 'createTextoDeclaracionJurada' })
  @Header('Cache-Control', 'no-store')
  @ApiCreatedResponse({ type: DeclaracionJuradaTextoDto })
  @ApiRespuestasProblema(400, 401, 403, 428)
  async crearTexto(
    @Body() body: DeclaracionJuradaTextoAltaDto,
  ): Promise<DeclaracionJuradaTextoDto> {
    return mapearTexto(await this.service.crearVersionTexto(body));
  }

  @Get('yo')
  @RequierePermiso('declaracion_jurada.leer')
  @ApiOperation({ operationId: 'listMisDeclaracionesJuradas' })
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: PaginaDeclaracionesJuradasDto })
  @ApiRespuestasProblema(400, 401, 403)
  async listarPropias(@Query() query: PaginacionQueryDto): Promise<PaginaDeclaracionesJuradasDto> {
    const pagina = await this.service.listarPropias({
      limite: query.limite ?? 50,
      cursor: query.cursor,
    });
    return { datos: pagina.datos.map(mapearDeclaracion), siguienteCursor: pagina.siguienteCursor };
  }

  @Post('yo')
  @RequierePermiso('declaracion_jurada.presentar')
  @Idempotente({ requerida: true })
  @ApiOperation({ operationId: 'createMiDeclaracionJurada' })
  @Header('Cache-Control', 'no-store')
  @ApiCreatedResponse({ type: DeclaracionJuradaDto })
  @ApiRespuestasProblema(400, 401, 403, 409, 422, 428)
  async presentar(@Body() body: DeclaracionJuradaPresentacionDto): Promise<DeclaracionJuradaDto> {
    return mapearDeclaracion(await this.service.presentar(body));
  }

  @Get()
  @RequierePermiso('declaracion_jurada.leer')
  @ApiOperation({ operationId: 'listDeclaracionesJuradas' })
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: PaginaDeclaracionesJuradasDto })
  @ApiRespuestasProblema(400, 401, 403)
  async listar(
    @Query() query: DeclaracionesJuradasQueryDto,
  ): Promise<PaginaDeclaracionesJuradasDto> {
    const pagina = await this.service.listar({
      profesionalId: query.profesionalId,
      estado: query.estado,
      limite: query.limite ?? 50,
      cursor: query.cursor,
    });
    return { datos: pagina.datos.map(mapearDeclaracion), siguienteCursor: pagina.siguienteCursor };
  }

  @Get(':declaracionId')
  @RequierePermiso('declaracion_jurada.leer')
  @ApiOperation({ operationId: 'getDeclaracionJurada' })
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: DeclaracionJuradaDto })
  @ApiRespuestasProblema(400, 401, 403, 404)
  async obtener(
    @Param('declaracionId', ParseUUIDPipe) declaracionId: string,
  ): Promise<DeclaracionJuradaDto> {
    return mapearDeclaracion(await this.service.obtener(declaracionId));
  }
}
