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
import { RequierePermiso } from '../../../common/decorators/requiere-permiso.decorator';
import { ListarTiposDocumentoQueryDto } from '../dto/documento-query.dto';
import {
  PaginaTiposDocumentoDto,
  TipoDocumentoAltaDto,
  TipoDocumentoCambiosDto,
  TipoDocumentoDto,
} from '../dto/tipo-documento.dto';
import { mapearTipoDocumento } from '../mappers/documentos.mapper';
import { TiposDocumentoService } from '../services/tipos-documento.service';

@ApiTags('tipos-documento')
@Controller({ path: 'tipos-documento', version: '1' })
export class TiposDocumentoController {
  constructor(private readonly service: TiposDocumentoService) {}

  @Get()
  @RequierePermiso('tipo_documento.leer')
  @ApiOperation({ operationId: 'listTiposDocumento' })
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: PaginaTiposDocumentoDto })
  @ApiRespuestasProblema(400, 401, 403)
  async listar(@Query() query: ListarTiposDocumentoQueryDto): Promise<PaginaTiposDocumentoDto> {
    const pagina = await this.service.listar({
      limite: query.limite ?? 50,
      cursor: query.cursor,
    });
    return {
      datos: pagina.datos.map(mapearTipoDocumento),
      siguienteCursor: pagina.siguienteCursor,
    };
  }

  @Post()
  @RequierePermiso('tipo_documento.crear')
  @ApiOperation({ operationId: 'createTipoDocumento' })
  @Header('Cache-Control', 'no-store')
  @ApiCreatedResponse({ type: TipoDocumentoDto })
  @ApiRespuestasProblema(400, 401, 403, 409)
  async crear(
    @Body() body: TipoDocumentoAltaDto,
    @Res({ passthrough: true }) res: { location: (url: string) => void },
  ): Promise<TipoDocumentoDto> {
    const creado = await this.service.crear(body);
    res.location(`/v1/tipos-documento/${creado.id}`);
    return mapearTipoDocumento(creado);
  }

  @Patch(':tipoDocumentoId')
  @RequierePermiso('tipo_documento.actualizar')
  @ApiOperation({ operationId: 'updateTipoDocumento' })
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: TipoDocumentoDto })
  @ApiRespuestasProblema(400, 401, 403, 404, 409)
  async actualizar(
    @Param('tipoDocumentoId', ParseUUIDPipe) tipoDocumentoId: string,
    @Body() body: TipoDocumentoCambiosDto,
  ): Promise<TipoDocumentoDto> {
    return mapearTipoDocumento(await this.service.actualizar(tipoDocumentoId, body));
  }
}
