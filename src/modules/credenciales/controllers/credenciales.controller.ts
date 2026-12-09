import { Controller, Get, Header, HttpCode, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiRespuestasProblema } from '../../../common/decorators/api-respuestas-problema.decorator';
import { Idempotente } from '../../../common/decorators/idempotente.decorator';
import { RequierePermiso } from '../../../common/decorators/requiere-permiso.decorator';
import { AccionAuditoria } from '../../auditoria/accion-auditoria.decorator';
import { CredencialDetalleDto } from '../dto/credencial-detalle.dto';
import { CredencialesService } from '../services/credenciales.service';

@ApiTags('credenciales')
@Controller({ path: 'profesionales', version: '1' })
export class CredencialesController {
  constructor(private readonly service: CredencialesService) {}

  // Declarada antes de ':profesionalId/credencial': 'yo' nunca se interpreta como UUID.
  @Get('yo/credencial')
  @RequierePermiso('credencial.leer')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ operationId: 'getMiCredencial' })
  @ApiOkResponse({ type: CredencialDetalleDto })
  @ApiRespuestasProblema(401, 403, 404, 422, 429)
  obtenerPropia(): Promise<CredencialDetalleDto> {
    return this.service.obtenerPropia();
  }

  @Get(':profesionalId/credencial')
  @RequierePermiso('credencial.leer')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ operationId: 'getCredencial' })
  @ApiOkResponse({ type: CredencialDetalleDto })
  @ApiRespuestasProblema(400, 401, 403, 404, 422, 429)
  obtener(
    @Param('profesionalId', ParseUUIDPipe) profesionalId: string,
  ): Promise<CredencialDetalleDto> {
    return this.service.obtener(profesionalId);
  }

  @Post(':profesionalId/credencial')
  @RequierePermiso('credencial.emitir')
  @Idempotente({ requerida: false })
  @AccionAuditoria('credencial.emitir')
  @ApiOperation({ operationId: 'issueCredencial' })
  @ApiCreatedResponse({ type: CredencialDetalleDto })
  @ApiRespuestasProblema(400, 401, 403, 404, 409, 422, 429)
  emitir(
    @Param('profesionalId', ParseUUIDPipe) profesionalId: string,
  ): Promise<CredencialDetalleDto> {
    return this.service.emitir(profesionalId);
  }

  @Post(':profesionalId/credencial/revocar')
  @HttpCode(204)
  @RequierePermiso('credencial.revocar')
  @AccionAuditoria('credencial.revocar')
  @ApiOperation({ operationId: 'revokeCredencial' })
  @ApiRespuestasProblema(400, 401, 403, 404, 429)
  async revocar(@Param('profesionalId', ParseUUIDPipe) profesionalId: string): Promise<void> {
    await this.service.revocar(profesionalId);
  }
}
