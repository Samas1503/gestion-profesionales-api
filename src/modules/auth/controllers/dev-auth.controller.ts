import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { ApiExtension, ApiOkResponse, ApiOperation } from '@nestjs/swagger';
import { DevSesionService } from '../services/dev-sesion.service';
import { IniciarSesionDevDto } from '../dto/iniciar-sesion-dev.dto';
import { SesionDevDto } from '../dto/sesion-dev.dto';
import { Publico } from '../../../common/decorators/publico.decorator';
import { Limite } from '../../../common/decorators/limite.decorator';
import { ApiRespuestasProblema } from '../../../common/decorators/api-respuestas-problema.decorator';

/**
 * Login de desarrollo (D7). Solo tiene sentido con `AUTH_DRIVER=dev`:
 * con otro driver el service responde 404 como si la ruta no existiera.
 */
@Controller({ path: 'auth/dev', version: '1' })
export class DevAuthController {
  constructor(private readonly service: DevSesionService) {}

  @Post('sesion')
  @HttpCode(200)
  @Publico()
  @Limite('auth')
  @ApiOperation({
    operationId: 'iniciarSesionDev',
    summary: 'Iniciar sesión con un usuario ficticio de desarrollo',
  })
  @ApiExtension('x-solo-desarrollo', true)
  @ApiOkResponse({ type: SesionDevDto })
  @ApiRespuestasProblema(400, 401, 404, 429)
  iniciarSesion(@Body() cuerpo: IniciarSesionDevDto): Promise<SesionDevDto> {
    return this.service.iniciarSesion(cuerpo.usuario, cuerpo.clave);
  }
}
