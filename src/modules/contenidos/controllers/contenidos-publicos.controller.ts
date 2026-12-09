import { Controller, Get, Header, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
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
      datos: pagina.datos.map(mapearContenidoPublico),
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
    return mapearContenidoPublico(await this.service.obtenerPublico({ tenantSlug, contenidoId }));
  }
}
