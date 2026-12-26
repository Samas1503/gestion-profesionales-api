import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiRespuestasProblema } from '../../../common/decorators/api-respuestas-problema.decorator';
import { RequierePermiso } from '../../../common/decorators/requiere-permiso.decorator';
import { SesionActual } from '../../../common/decorators/sesion-actual.decorator';
import { Sesion } from '../../../common/contexto/contexto-request';
import { ConsentimientosService } from '../services/consentimientos.service';
import { CrearConsentimientoDto, RevocarConsentimientoDto } from '../dto/clinica.dto';

@ApiTags('consentimientos')
@Controller({ version: '1' })
export class ConsentimientosController {
  constructor(private readonly consentimientos: ConsentimientosService) {}

  @Post('pacientes/:pacienteId/consentimientos')
  @RequierePermiso('consentimiento.registrar')
  @ApiOperation({ operationId: 'createConsentimiento' })
  @Header('Cache-Control', 'no-store')
  @ApiRespuestasProblema(400, 401, 403, 404, 422)
  crear(
    @Param('pacienteId', ParseUUIDPipe) pacienteId: string,
    @Body() body: CrearConsentimientoDto,
    @SesionActual() sesion: Sesion,
  ) {
    return this.consentimientos.crearConsentimiento(pacienteId, body, sesion);
  }

  @Post('consentimientos/:consentimientoId/revocar')
  @HttpCode(200)
  @RequierePermiso('consentimiento.revocar')
  @ApiOperation({ operationId: 'revocarConsentimiento' })
  @Header('Cache-Control', 'no-store')
  @ApiRespuestasProblema(400, 401, 403, 404, 409)
  revocar(
    @Param('consentimientoId', ParseUUIDPipe) consentimientoId: string,
    @Body() body: RevocarConsentimientoDto,
    @SesionActual() sesion: Sesion,
  ) {
    return this.consentimientos.revocarConsentimiento(consentimientoId, body, sesion);
  }

  @Get('consentimiento-plantillas/vigente')
  @RequierePermiso('consentimiento.registrar')
  @ApiOperation({ operationId: 'getConsentimientoPlantillaVigente' })
  @Header('Cache-Control', 'no-store')
  @ApiRespuestasProblema(401, 403, 404)
  vigente() {
    return this.consentimientos.consentimientoVigenteTexto();
  }
}
