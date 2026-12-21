import {
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Query,
  Res,
  StreamableFile,
} from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiProduces, ApiTags } from '@nestjs/swagger';
import { ApiRespuestasProblema } from '../../../common/decorators/api-respuestas-problema.decorator';
import { Limite } from '../../../common/decorators/limite.decorator';
import { Publico } from '../../../common/decorators/publico.decorator';
import { ContenidoPublicoDto, PaginaContenidosPublicosDto } from '../dto/contenido.dto';
import { ListarContenidosPublicosQueryDto } from '../dto/contenido-query.dto';
import { mapearContenidoPublico } from '../mappers/contenido.mapper';
import { ContenidosService } from '../services/contenidos.service';

/**
 * Contenidos públicos del portal: sin token ni X-Tenant-Slug; el tenant va en
 * la ruta y se resuelve en el servidor con app.tenant_id_por_slug (HU-3.3).
 */
@ApiTags('contenidos-publicos')
@Controller({ path: 'publico/:tenantSlug/contenidos', version: '1' })
@Publico()
@Limite('publico')
export class ContenidosPublicosController {
  constructor(private readonly service: ContenidosService) {}

  @Get()
  @ApiOperation({ operationId: 'listContenidosPublicos' })
  @Header('Cache-Control', 'public, max-age=300')
  @ApiOkResponse({ type: PaginaContenidosPublicosDto })
  @ApiRespuestasProblema(400, 404, 429)
  async listar(
    @Param('tenantSlug') tenantSlug: string,
    @Query() query: ListarContenidosPublicosQueryDto,
  ): Promise<PaginaContenidosPublicosDto> {
    const pagina = await this.service.listarPublicos({
      tenantSlug,
      tipo: query.tipo,
      abiertoOtrasProvincias: query.abiertoOtrasProvincias,
      vigentes: query.vigentes ?? true,
      limite: query.limite ?? 50,
      cursor: query.cursor,
    });
    return {
      datos: pagina.datos.map((c) => mapearContenidoPublico(c, tenantSlug)),
      siguienteCursor: pagina.siguienteCursor,
    };
  }

  @Get(':contenidoId')
  @ApiOperation({ operationId: 'getContenidoPublico' })
  @Header('Cache-Control', 'public, max-age=300')
  @ApiOkResponse({ type: ContenidoPublicoDto })
  @ApiRespuestasProblema(400, 404, 429)
  async obtener(
    @Param('tenantSlug') tenantSlug: string,
    @Param('contenidoId', ParseUUIDPipe) contenidoId: string,
  ): Promise<ContenidoPublicoDto> {
    return mapearContenidoPublico(
      await this.service.obtenerPublico({ tenantSlug, contenidoId }),
      tenantSlug,
    );
  }

  /**
   * Portada de un curso/evento publicado: sirve los bytes de la imagen más
   * reciente o el mismo 404 problem+json de cualquier otro faltante
   * (HU-3.7). Nunca expone el id del archivo ni la ruta interna.
   */
  @Get(':contenidoId/portada')
  @ApiOperation({ operationId: 'getPortadaContenidoPublico' })
  @ApiProduces('image/*')
  @Header('Cache-Control', 'public, max-age=300')
  @Header('X-Content-Type-Options', 'nosniff')
  @ApiOkResponse({ description: 'Imagen de portada', schema: { type: 'string', format: 'binary' } })
  @ApiRespuestasProblema(400, 404, 429)
  async portada(
    @Param('tenantSlug') tenantSlug: string,
    @Param('contenidoId', ParseUUIDPipe) contenidoId: string,
    @Res({ passthrough: true }) res: { set: (headers: Record<string, string>) => void },
  ): Promise<StreamableFile> {
    const portada = await this.service.portadaPublica({ tenantSlug, contenidoId });
    res.set({
      'Content-Type': portada.mimeType,
      'Content-Length': String(portada.tamanoBytes),
      'Content-Disposition': 'inline',
    });
    return new StreamableFile(portada.stream);
  }
}
