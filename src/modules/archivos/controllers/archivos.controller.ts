import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBody,
  ApiConsumes,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { ApiRespuestasProblema } from '../../../common/decorators/api-respuestas-problema.decorator';
import { RequierePermiso } from '../../../common/decorators/requiere-permiso.decorator';
import { ArchivoDto, ListaArchivosDto, SubirArchivoDto } from '../dto/archivo.dto';
import { ListarArchivosQueryDto } from '../dto/archivo-query.dto';
import { ArchivoEntity, ArchivoMultipart } from '../entities/archivo.entity';
import { ArchivosService } from '../services/archivos.service';

function aDto(a: ArchivoEntity): ArchivoDto {
  return {
    id: a.id,
    contexto: a.contexto,
    entidadTipo: a.entidadTipo,
    entidadId: a.entidadId,
    nombreOriginal: a.nombreOriginal,
    mimeType: a.mimeType,
    extension: a.extension,
    tamanoBytes: a.tamanoBytes,
    sha256: a.sha256,
    urlContenido: `/v1/archivos/${a.id}/contenido`,
    creadoEn: a.creadoEn,
    actualizadoEn: a.actualizadoEn,
  };
}

@ApiTags('archivos')
@Controller({ path: 'archivos', version: '1' })
export class ArchivosController {
  constructor(private readonly service: ArchivosService) {}

  @Post()
  @RequierePermiso('archivo.crear')
  @UseInterceptors(FileInterceptor('archivo', { limits: { fileSize: 50 * 1024 * 1024 } }))
  @ApiOperation({ operationId: 'uploadArchivo' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['archivo', 'contexto'],
      properties: {
        archivo: { type: 'string', format: 'binary' },
        contexto: { type: 'string' },
        entidadTipo: { type: 'string' },
        entidadId: { type: 'string', format: 'uuid' },
      },
    },
  })
  @Header('Cache-Control', 'no-store')
  @ApiCreatedResponse({ type: ArchivoDto })
  @ApiRespuestasProblema(400, 401, 403, 413, 422)
  async subir(
    @UploadedFile() archivo: ArchivoMultipart | undefined,
    @Body() body: SubirArchivoDto,
  ): Promise<ArchivoDto> {
    return aDto(await this.service.subir(archivo, body));
  }

  @Get()
  @RequierePermiso('archivo.leer')
  @ApiOperation({ operationId: 'listArchivos' })
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: ListaArchivosDto })
  @ApiRespuestasProblema(400, 401, 403)
  async listar(@Query() query: ListarArchivosQueryDto): Promise<ListaArchivosDto> {
    const datos = await this.service.listar({
      contexto: query.contexto,
      entidadTipo: query.entidadTipo,
      entidadId: query.entidadId,
      limite: query.limite ?? 50,
    });
    return { datos: datos.map(aDto) };
  }

  @Get(':archivoId/contenido')
  @RequierePermiso('archivo.leer')
  @ApiOperation({ operationId: 'downloadArchivo' })
  @Header('Cache-Control', 'private, no-store')
  @ApiRespuestasProblema(401, 403, 404)
  async contenido(
    @Param('archivoId', ParseUUIDPipe) archivoId: string,
    @Res({ passthrough: true }) res: { set: (headers: Record<string, string>) => void },
  ): Promise<StreamableFile> {
    const archivo = await this.service.obtener(archivoId);
    res.set({
      'Content-Type': archivo.mimeType,
      'Content-Length': String(archivo.tamanoBytes),
      'Content-Disposition': `inline; filename*=UTF-8''${encodeURIComponent(archivo.nombreOriginal)}`,
      'X-Content-Type-Options': 'nosniff',
    });
    return new StreamableFile(await this.service.abrir(archivo));
  }

  @Get(':archivoId')
  @RequierePermiso('archivo.leer')
  @ApiOperation({ operationId: 'getArchivo' })
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: ArchivoDto })
  @ApiRespuestasProblema(401, 403, 404)
  async obtener(@Param('archivoId', ParseUUIDPipe) archivoId: string): Promise<ArchivoDto> {
    return aDto(await this.service.obtener(archivoId));
  }
}
