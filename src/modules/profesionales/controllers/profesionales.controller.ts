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
  Res,
} from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiRespuestasProblema } from '../../../common/decorators/api-respuestas-problema.decorator';
import { PaginacionQueryDto } from '../../../common/pagination/paginacion-query.dto';
import { RequierePermiso } from '../../../common/decorators/requiere-permiso.decorator';
import { ProfesionalAltaDto, ProfesionalCambiosDto } from '../dto/profesional-entrada.dto';
import { DatosPersonalesPropiosCambiosDto } from '../dto/datos-personales.dto';
import {
  ExportProfesionalesQueryDto,
  ListProfesionalesQueryDto,
} from '../dto/profesional-query.dto';
import {
  LegajoPropioDto,
  PaginaProfesionalesDto,
  ProfesionalDetalleDto,
} from '../dto/profesional-respuesta.dto';
import { ProfesionalesService } from '../services/profesionales.service';
import { DocumentosService } from '../../documentos/services/documentos.service';
import {
  DocumentoDto,
  DocumentoPresentacionDto,
  DocumentoRePresentacionDto,
  PaginaDocumentosDto,
} from '../../documentos/dto/documento.dto';
import { mapearDocumento } from '../../documentos/mappers/documentos.mapper';

type RespuestaHttp = {
  setHeader: (nombre: string, valor: string) => void;
  send?: (cuerpo: string) => void;
};

@ApiTags('profesionales')
@Controller({ path: 'profesionales', version: '1' })
export class ProfesionalesController {
  constructor(
    private readonly service: ProfesionalesService,
    private readonly documentos: DocumentosService,
  ) {}

  @Get()
  @RequierePermiso('profesional.leer')
  @ApiOperation({ operationId: 'listProfesionales' })
  @ApiOkResponse({ type: PaginaProfesionalesDto })
  @ApiRespuestasProblema(400, 401, 403, 429)
  listar(@Query() query: ListProfesionalesQueryDto): Promise<PaginaProfesionalesDto> {
    return this.service.listar({
      q: query.q,
      estadoHabilitacion: query.estadoHabilitacion,
      limite: query.limite ?? 50,
      cursor: query.cursor,
    });
  }

  @Post()
  @RequierePermiso('profesional.crear')
  @ApiOperation({ operationId: 'createProfesional' })
  @ApiCreatedResponse({ type: ProfesionalDetalleDto })
  @ApiRespuestasProblema(400, 401, 403, 409, 429)
  async crear(
    @Body() body: ProfesionalAltaDto,
    @Res({ passthrough: true }) res: RespuestaHttp,
  ): Promise<ProfesionalDetalleDto> {
    const creado = await this.service.crear(body);
    res.setHeader('Location', `/v1/profesionales/${creado.id}`);
    return creado;
  }

  // Declarada antes de ':profesionalId': 'yo' nunca se interpreta como UUID.
  @Get('exportacion')
  @RequierePermiso('profesional.exportar')
  @ApiOperation({ operationId: 'exportProfesionalesCsv' })
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ content: { 'text/csv': { schema: { type: 'string' } } } })
  @ApiRespuestasProblema(400, 401, 403, 422, 429)
  async exportarCsv(
    @Query() query: ExportProfesionalesQueryDto,
    @Res({ passthrough: true }) res: RespuestaHttp,
  ): Promise<void> {
    const exportacion = await this.service.exportarCsv({
      estadoHabilitacion: query.estadoHabilitacion,
    });
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${exportacion.nombreArchivo}"`);
    res.send?.(exportacion.contenido);
  }

  @Get('yo')
  @RequierePermiso('profesional.leer')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ operationId: 'getMiLegajo' })
  @ApiOkResponse({ type: LegajoPropioDto })
  @ApiRespuestasProblema(401, 403, 429)
  obtenerPropio(): Promise<LegajoPropioDto> {
    return this.service.obtenerPropio();
  }

  @Patch('yo')
  @RequierePermiso('datos_personales.actualizar_propio')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ operationId: 'updateMiLegajo' })
  @ApiOkResponse({ type: LegajoPropioDto })
  @ApiRespuestasProblema(400, 401, 403, 429)
  actualizarPropio(@Body() body: DatosPersonalesPropiosCambiosDto): Promise<LegajoPropioDto> {
    return this.service.actualizarPropio(body);
  }

  @Post('yo/documentos')
  @RequierePermiso('documento.presentar')
  @ApiOperation({ operationId: 'createMiDocumento' })
  @Header('Cache-Control', 'no-store')
  @ApiCreatedResponse({ type: DocumentoDto })
  @ApiRespuestasProblema(400, 401, 403, 409, 422, 429)
  async presentarDocumentoPropio(
    @Body() body: DocumentoPresentacionDto,
    @Res({ passthrough: true }) res: RespuestaHttp,
  ): Promise<DocumentoDto> {
    const creado = await this.documentos.presentarPropio(body);
    res.setHeader('Location', `/v1/profesionales/yo/documentos/${creado.id}`);
    return mapearDocumento(creado);
  }

  @Get('yo/documentos')
  @RequierePermiso('documento.leer')
  @ApiOperation({ operationId: 'listMisDocumentos' })
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: PaginaDocumentosDto })
  @ApiRespuestasProblema(400, 401, 403, 429)
  async listarDocumentosPropios(@Query() query: PaginacionQueryDto): Promise<PaginaDocumentosDto> {
    const pagina = await this.documentos.listarPropios({
      limite: query.limite ?? 50,
      cursor: query.cursor,
    });
    return {
      datos: pagina.datos.map(mapearDocumento),
      siguienteCursor: pagina.siguienteCursor,
    };
  }

  @Patch('yo/documentos/:documentoId')
  @RequierePermiso('documento.presentar')
  @ApiOperation({ operationId: 'updateMiDocumento' })
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: DocumentoDto })
  @ApiRespuestasProblema(400, 401, 403, 404, 409, 422, 429)
  async rePresentarDocumentoPropio(
    @Param('documentoId', ParseUUIDPipe) documentoId: string,
    @Body() body: DocumentoRePresentacionDto,
  ): Promise<DocumentoDto> {
    return mapearDocumento(await this.documentos.rePresentarPropio(documentoId, body.archivoId));
  }

  @Get(':profesionalId')
  @RequierePermiso('profesional.leer')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ operationId: 'getProfesional' })
  @ApiOkResponse({ type: ProfesionalDetalleDto })
  @ApiRespuestasProblema(400, 401, 403, 404, 429)
  obtener(
    @Param('profesionalId', ParseUUIDPipe) profesionalId: string,
  ): Promise<ProfesionalDetalleDto> {
    return this.service.obtener(profesionalId);
  }

  @Patch(':profesionalId')
  @RequierePermiso('profesional.actualizar')
  @ApiOperation({ operationId: 'updateProfesional' })
  @ApiOkResponse({ type: ProfesionalDetalleDto })
  @ApiRespuestasProblema(400, 401, 403, 404, 409, 429)
  actualizar(
    @Param('profesionalId', ParseUUIDPipe) profesionalId: string,
    @Body() body: ProfesionalCambiosDto,
  ): Promise<ProfesionalDetalleDto> {
    return this.service.actualizar(profesionalId, body);
  }
}
