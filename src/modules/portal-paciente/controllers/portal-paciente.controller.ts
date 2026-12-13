import { Body, Controller, HttpCode, Param, Post } from '@nestjs/common';
import { ApiAcceptedResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiRespuestasProblema } from '../../../common/decorators/api-respuestas-problema.decorator';
import { Limite } from '../../../common/decorators/limite.decorator';
import { Publico } from '../../../common/decorators/publico.decorator';
import { CrearSesionDto } from '../dto/crear-sesion.dto';
import { SesionPortalDto } from '../dto/respuestas.dto';
import { SolicitarOtpDto } from '../dto/solicitar-otp.dto';
import { PortalPacienteService } from '../services/portal-paciente.service';

/**
 * HU-2.15: identificación del paciente por documento + OTP por WhatsApp.
 * Respuestas uniformes: 202 siempre en otp (inexistente o sin teléfono no se
 * distinguen), 401 uniforme en sesion.
 */
@ApiTags('portal-paciente')
@Controller({ path: 'publico/:tenantSlug/turnos/paciente', version: '1' })
@Publico()
export class PortalPacienteController {
  constructor(private readonly service: PortalPacienteService) {}

  @Post('otp')
  @HttpCode(202)
  @Limite('reserva')
  @ApiOperation({ operationId: 'portalPacienteOtp' })
  @ApiAcceptedResponse({
    description: 'Aceptado siempre: si hay teléfono registrado se envía el código',
  })
  @ApiRespuestasProblema(400, 404, 429)
  async solicitarOtp(
    @Param('tenantSlug') tenantSlug: string,
    @Body() dto: SolicitarOtpDto,
  ): Promise<Record<string, never>> {
    await this.service.solicitarOtp({
      tenantSlug,
      documentoTipo: dto.documentoTipo,
      documentoNumero: dto.documentoNumero,
    });
    return {};
  }

  @Post('sesion')
  @HttpCode(200)
  @Limite('reserva')
  @ApiOperation({ operationId: 'portalPacienteSesion' })
  @ApiOkResponse({ type: SesionPortalDto })
  @ApiRespuestasProblema(400, 401, 404, 429)
  async crearSesion(
    @Param('tenantSlug') tenantSlug: string,
    @Body() dto: CrearSesionDto,
  ): Promise<SesionPortalDto> {
    return this.service.crearSesion({
      tenantSlug,
      documentoTipo: dto.documentoTipo,
      documentoNumero: dto.documentoNumero,
      codigo: dto.codigo,
    });
  }
}
