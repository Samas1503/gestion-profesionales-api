import { Controller, Get, Header, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiRespuestasProblema } from '../../../common/decorators/api-respuestas-problema.decorator';
import { Limite } from '../../../common/decorators/limite.decorator';
import { Publico } from '../../../common/decorators/publico.decorator';
import {
  PaginaPerfilPublicoResumenDto,
  PerfilPublicoDto,
  PerfilesPublicosQueryDto,
} from '../dto/perfil-publico.dto';
import { mapearPerfilPublico, mapearPerfilPublicoResumen } from '../mappers/portal-publico.mapper';
import { PortalPublicoService } from '../services/portal-publico.service';

/**
 * Perfil público de profesionales habilitados (§7 bis, D18–D20). Sin token ni
 * X-Tenant-Slug; el tenant va en la ruta. Solo columnas de la lista blanca.
 */
@ApiTags('profesionales')
@Controller({ path: 'publico/:tenantSlug/profesionales', version: '1' })
@Publico()
@Limite('publico')
export class PerfilesPublicosController {
  constructor(private readonly service: PortalPublicoService) {}

  @Get()
  @ApiOperation({ operationId: 'listPerfilesPublicos' })
  @Header('Cache-Control', 'public, max-age=60')
  @ApiOkResponse({ type: PaginaPerfilPublicoResumenDto })
  @ApiRespuestasProblema(400, 404, 429)
  async listar(
    @Param('tenantSlug') tenantSlug: string,
    @Query() query: PerfilesPublicosQueryDto,
  ): Promise<PaginaPerfilPublicoResumenDto> {
    const pagina = await this.service.perfiles({
      tenantSlug,
      q: query.q,
      limite: query.limite ?? 50,
      cursor: query.cursor,
    });
    return {
      datos: pagina.datos.map(mapearPerfilPublicoResumen),
      siguienteCursor: pagina.siguienteCursor,
    };
  }

  @Get(':profesionalId')
  @ApiOperation({ operationId: 'getPerfilPublico' })
  @Header('Cache-Control', 'public, max-age=60')
  @ApiOkResponse({ type: PerfilPublicoDto })
  @ApiRespuestasProblema(400, 404, 429)
  async obtener(
    @Param('tenantSlug') tenantSlug: string,
    @Param('profesionalId', ParseUUIDPipe) profesionalId: string,
  ): Promise<PerfilPublicoDto> {
    const { resumen, formacion } = await this.service.perfil({ tenantSlug, profesionalId });
    return mapearPerfilPublico(resumen, formacion);
  }
}
