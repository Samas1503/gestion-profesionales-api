import { Controller, Get, Header, Query } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiRespuestasProblema } from '../../../common/decorators/api-respuestas-problema.decorator';
import { RequierePermiso } from '../../../common/decorators/requiere-permiso.decorator';
import { ListCredencialesQueryDto, PaginaCredencialesDto } from '../dto/credencial-listado.dto';
import { CredencialesService } from '../services/credenciales.service';

@ApiTags('credenciales')
@Controller({ path: 'credenciales', version: '1' })
export class CredencialesListadoController {
  constructor(private readonly service: CredencialesService) {}

  @Get()
  @RequierePermiso('credencial.leer')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ operationId: 'listCredenciales' })
  @ApiOkResponse({ type: PaginaCredencialesDto })
  @ApiRespuestasProblema(400, 401, 403, 422, 429)
  listar(@Query() query: ListCredencialesQueryDto): Promise<PaginaCredencialesDto> {
    return this.service.listar({
      q: query.q,
      conCredencial: query.conCredencial,
      limite: query.limite ?? 50,
      cursor: query.cursor,
    });
  }
}
