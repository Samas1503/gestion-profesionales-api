import { Body, Controller, Header, HttpCode, Post } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiRespuestasProblema } from '../../../common/decorators/api-respuestas-problema.decorator';
import { AccionAuditoria } from '../../auditoria/accion-auditoria.decorator';
import { Limite } from '../../../common/decorators/limite.decorator';
import { SoloAutenticado } from '../../../common/decorators/solo-autenticado.decorator';
import { VinculacionGoogleDto, VinculacionGoogleRespuestaDto } from '../dto/vinculacion-google.dto';
import { VinculacionGoogleService } from '../services/vinculacion-google.service';

@ApiTags('auth')
@Controller({ path: 'auth', version: '1' })
export class VinculacionGoogleController {
  constructor(private readonly service: VinculacionGoogleService) {}

  @Post('vincular-google')
  @HttpCode(200)
  @SoloAutenticado()
  @Limite('auth')
  @AccionAuditoria('usuario.vincular_google')
  @ApiOperation({
    operationId: 'vincularCuentaGoogle',
    summary: 'Materializa la cuenta automática del matriculado en su primer ingreso con Google',
  })
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: VinculacionGoogleRespuestaDto })
  @ApiRespuestasProblema(400, 401, 403, 404, 429)
  vincular(@Body() body: VinculacionGoogleDto): Promise<VinculacionGoogleRespuestaDto> {
    return this.service.vincular(body.tenantSlug);
  }
}
