import { Controller, Get, Query } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequierePermiso } from '../../../common/decorators/requiere-permiso.decorator';
import { ApiRespuestasProblema } from '../../../common/decorators/api-respuestas-problema.decorator';
import { AuditoriaConsultaService } from '../services/auditoria-consulta.service';
import { AuditoriaQueryDto } from './auditoria-query.dto';
import { PaginaAuditoriaDto } from './auditoria-item.dto';

@ApiTags('auditoria')
@Controller({ path: 'auditoria', version: '1' })
export class AuditoriaController {
  constructor(private readonly consulta: AuditoriaConsultaService) {}

  @Get()
  @RequierePermiso('auditoria.leer')
  @ApiOperation({
    operationId: 'listAuditoria',
    summary: 'Lee la auditoría del tenant con filtros y cursor',
  })
  @ApiOkResponse({ type: PaginaAuditoriaDto })
  @ApiRespuestasProblema(400, 401, 403, 429, 500)
  async listar(@Query() query: AuditoriaQueryDto): Promise<PaginaAuditoriaDto> {
    return this.consulta.listar(query);
  }
}
