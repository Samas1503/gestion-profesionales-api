import {
  Body,
  Controller,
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
import { ListarDocumentosQueryDto, ListarFaltantesQueryDto } from '../dto/documento-query.dto';
import {
  DocumentoAltaDto,
  DocumentoCambiosDto,
  DocumentoDto,
  DocumentoObservacionDto,
  DocumentoRechazoDto,
  PaginaDocumentosDto,
  PaginaFaltantesDto,
} from '../dto/documento.dto';
import { mapearDocumento, mapearFaltante } from '../mappers/documentos.mapper';
import { DocumentosService } from '../services/documentos.service';

@ApiTags('documentos')
@Controller({ path: 'documentos', version: '1' })
export class DocumentosController {
  constructor(private readonly service: DocumentosService) {}

  // La ruta faltantes se declara antes que {documentoId}.
  @Get('faltantes')
  @RequierePermiso('documento.leer')
  @ApiOperation({ operationId: 'listDocumentosFaltantes' })
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: PaginaFaltantesDto })
  @ApiRespuestasProblema(400, 401, 403)
  async faltantes(@Query() query: ListarFaltantesQueryDto): Promise<PaginaFaltantesDto> {
    const pagina = await this.service.faltantes({
      anio: query.anio,
      tipoDocumentoId: query.tipoDocumentoId,
      estadoHabilitacion: query.estadoHabilitacion,
      limite: query.limite ?? 50,
      cursor: query.cursor,
    });
    return {
      datos: pagina.datos.map(mapearFaltante),
      siguienteCursor: pagina.siguienteCursor,
    };
  }

  @Get()
  @RequierePermiso('documento.leer')
  @ApiOperation({ operationId: 'listDocumentos' })
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: PaginaDocumentosDto })
  @ApiRespuestasProblema(400, 401, 403)
  async listar(@Query() query: ListarDocumentosQueryDto): Promise<PaginaDocumentosDto> {
    const pagina = await this.service.listar({
      profesionalId: query.profesionalId,
      tipoDocumentoId: query.tipoDocumentoId,
      estado: query.estado,
      anio: query.anio,
      limite: query.limite ?? 50,
      cursor: query.cursor,
    });
    return {
      datos: pagina.datos.map(mapearDocumento),
      siguienteCursor: pagina.siguienteCursor,
    };
  }

  @Post()
  @RequierePermiso('documento.crear')
  @ApiOperation({ operationId: 'createDocumento' })
  @Header('Cache-Control', 'no-store')
  @ApiCreatedResponse({ type: DocumentoDto })
  @ApiRespuestasProblema(400, 401, 403, 409, 422)
  async crear(
    @Body() body: DocumentoAltaDto,
    @Res({ passthrough: true }) res: { location: (url: string) => void },
  ): Promise<DocumentoDto> {
    const creado = await this.service.crear(body);
    res.location(`/v1/documentos/${creado.id}`);
    return mapearDocumento(creado);
  }

  @Patch(':documentoId')
  @RequierePermiso('documento.actualizar')
  @ApiOperation({ operationId: 'updateDocumento' })
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: DocumentoDto })
  @ApiRespuestasProblema(400, 401, 403, 404, 409, 422)
  async actualizar(
    @Param('documentoId', ParseUUIDPipe) documentoId: string,
    @Body() body: DocumentoCambiosDto,
  ): Promise<DocumentoDto> {
    return mapearDocumento(await this.service.actualizar(documentoId, body));
  }

  @Post(':documentoId/aprobar')
  @HttpCode(200)
  @RequierePermiso('documento.revisar')
  @AccionAuditoria('documento.aprobar')
  @ApiOperation({ operationId: 'aprobarDocumento' })
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: DocumentoDto })
  @ApiRespuestasProblema(400, 401, 403, 404, 409, 429)
  async aprobar(@Param('documentoId', ParseUUIDPipe) documentoId: string): Promise<DocumentoDto> {
    return mapearDocumento(await this.service.revisar(documentoId, 'aprobar'));
  }

  @Post(':documentoId/observar')
  @HttpCode(200)
  @RequierePermiso('documento.revisar')
  @AccionAuditoria('documento.observar')
  @ApiOperation({ operationId: 'observarDocumento' })
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: DocumentoDto })
  @ApiRespuestasProblema(400, 401, 403, 404, 409, 429)
  async observar(
    @Param('documentoId', ParseUUIDPipe) documentoId: string,
    @Body() body: DocumentoObservacionDto,
  ): Promise<DocumentoDto> {
    return mapearDocumento(await this.service.revisar(documentoId, 'observar', body.motivo));
  }

  @Post(':documentoId/rechazar')
  @HttpCode(200)
  @RequierePermiso('documento.revisar')
  @AccionAuditoria('documento.rechazar')
  @ApiOperation({ operationId: 'rechazarDocumento' })
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: DocumentoDto })
  @ApiRespuestasProblema(400, 401, 403, 404, 409, 429)
  async rechazar(
    @Param('documentoId', ParseUUIDPipe) documentoId: string,
    @Body() body: DocumentoRechazoDto,
  ): Promise<DocumentoDto> {
    return mapearDocumento(await this.service.revisar(documentoId, 'rechazar', body.motivo));
  }
}
