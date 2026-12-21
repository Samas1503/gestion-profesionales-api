import { Controller, Get, HttpCode, Post } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { AuthService } from '../services/auth.service';
import { SesionDto } from '../dto/sesion.dto';
import { RequierePermiso } from '../../../common/decorators/requiere-permiso.decorator';
import { SesionActual } from '../../../common/decorators/sesion-actual.decorator';
import { Sesion } from '../../../common/contexto/contexto-request';
import { Limite } from '../../../common/decorators/limite.decorator';
import { ApiRespuestasProblema } from '../../../common/decorators/api-respuestas-problema.decorator';

@Controller({ path: 'auth', version: '1' })
export class AuthController {
  constructor(private readonly service: AuthService) {}

  @Get('me')
  @RequierePermiso('sesion.leer')
  @Limite('auth')
  @ApiOperation({ operationId: 'getMe', summary: 'Sesión actual desde las membresías' })
  @ApiOkResponse({ type: SesionDto })
  @ApiRespuestasProblema(400, 401, 403, 429)
  me(@SesionActual() sesion: Sesion): Promise<SesionDto> {
    return this.service.me(sesion);
  }

  // Cerrar sesión es de cualquier sesión: toda membresía tiene 'sesion.leer' en la matriz.
  @Post('cerrar-sesion')
  @RequierePermiso('sesion.leer')
  @Limite('auth')
  @HttpCode(204)
  @ApiOperation({
    operationId: 'cerrarSesion',
    summary: 'Cerrar sesión (el token dev no tiene estado; queda auditado)',
  })
  @ApiResponse({ status: 204, description: 'Sesión cerrada' })
  @ApiRespuestasProblema(400, 401, 403, 429)
  async cerrarSesion(): Promise<void> {
    await this.service.cerrarSesion();
  }
}
