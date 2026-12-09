import { Controller, Get, Header, Param, Query } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiRespuestasProblema } from '../../../common/decorators/api-respuestas-problema.decorator';
import { Limite } from '../../../common/decorators/limite.decorator';
import { Publico } from '../../../common/decorators/publico.decorator';
import { PadronPublicoQueryDto, PaginaPadronDto } from '../dto/padron.dto';
import { mapearPadronItem } from '../mappers/portal-publico.mapper';
import { PortalPublicoService } from '../services/portal-publico.service';

/**
 * Padrón público de habilitados (HU-3.1, HU-3.2): sin token ni X-Tenant-Slug;
 * el tenant va en la ruta y se resuelve en el servidor con app.tenant_id_por_slug.
 * Se pide desde el servidor de Next con caché de hasta 60 s (RN-0.37).
 */
@ApiTags('contenidos')
@Controller({ path: 'publico/:tenantSlug/padron', version: '1' })
@Publico()
@Limite('publico')
export class PadronPublicoController {
  constructor(private readonly service: PortalPublicoService) {}

  @Get()
  @ApiOperation({ operationId: 'getPadronPublico' })
  @Header('Cache-Control', 'public, max-age=60')
  @ApiOkResponse({ type: PaginaPadronDto })
  @ApiRespuestasProblema(400, 404, 429)
  async padron(
    @Param('tenantSlug') tenantSlug: string,
    @Query() query: PadronPublicoQueryDto,
  ): Promise<PaginaPadronDto> {
    const pagina = await this.service.padron({
      tenantSlug,
      q: query.q,
      matricula: query.matricula,
      limite: query.limite ?? 50,
      cursor: query.cursor,
    });
    return {
      datos: pagina.datos.map(mapearPadronItem),
      siguienteCursor: pagina.siguienteCursor,
    };
  }
}
