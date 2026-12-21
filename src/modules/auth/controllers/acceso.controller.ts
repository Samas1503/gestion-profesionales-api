import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { IngresoService } from '../services/ingreso.service';
import { ContrasenaService } from '../services/contrasena.service';
import { IngresoDto } from '../dto/ingreso.dto';
import { SesionIngresoDto } from '../dto/sesion-ingreso.dto';
import { CambiarContrasenaDto } from '../dto/cambiar-contrasena.dto';
import { Publico } from '../../../common/decorators/publico.decorator';
import { RequierePermiso } from '../../../common/decorators/requiere-permiso.decorator';
import { SesionActual } from '../../../common/decorators/sesion-actual.decorator';
import { Sesion } from '../../../common/contexto/contexto-request';
import { Limite } from '../../../common/decorators/limite.decorator';
import { ApiRespuestasProblema } from '../../../common/decorators/api-respuestas-problema.decorator';

/**
 * Ingreso con identificador (username, DNI o correo) y contraseña propia,
 * y resolución de la contraseña inicial. Convive con `/auth/dev/sesion`
 * (desarrollo) y con el futuro ingreso con Google (ADR 0023).
 */
@Controller({ path: 'auth', version: '1' })
export class AccesoController {
  constructor(
    private readonly ingreso: IngresoService,
    private readonly contrasenas: ContrasenaService,
  ) {}

  @Post('ingreso')
  @HttpCode(200)
  @Publico()
  @Limite('auth')
  @ApiOperation({
    operationId: 'ingresar',
    summary: 'Ingresar con username, DNI o correo y contraseña',
  })
  @ApiOkResponse({ type: SesionIngresoDto })
  @ApiRespuestasProblema(400, 401, 429)
  entrar(@Body() cuerpo: IngresoDto): Promise<SesionIngresoDto> {
    return this.ingreso.ingresar(cuerpo.identificador, cuerpo.contrasena);
  }

  @Post('cambiar-contrasena')
  @HttpCode(204)
  @RequierePermiso('sesion.leer')
  @Limite('auth')
  @ApiOperation({
    operationId: 'cambiarContrasena',
    summary: 'Cambiar la contraseña verificando la actual',
  })
  @ApiResponse({ status: 204, description: 'Contraseña cambiada' })
  @ApiRespuestasProblema(400, 401, 403, 422, 429)
  cambiarContrasena(
    @SesionActual() sesion: Sesion,
    @Body() cuerpo: CambiarContrasenaDto,
  ): Promise<void> {
    return this.contrasenas.cambiar(sesion.userId, cuerpo.contrasenaActual, cuerpo.contrasenaNueva);
  }

  @Post('mantener-contrasena-inicial')
  @HttpCode(204)
  @RequierePermiso('sesion.leer')
  @Limite('auth')
  @ApiOperation({
    operationId: 'mantenerContrasenaInicial',
    summary: 'Mantener la contraseña inicial (resuelve la pantalla de primer ingreso)',
  })
  @ApiResponse({ status: 204, description: 'Marca de primer ingreso resuelta' })
  @ApiRespuestasProblema(400, 401, 403, 422, 429)
  mantenerContrasenaInicial(@SesionActual() sesion: Sesion): Promise<void> {
    return this.contrasenas.mantenerInicial(sesion.userId);
  }
}
