import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiRespuestasProblema } from '../../../common/decorators/api-respuestas-problema.decorator';
import { RequierePermiso } from '../../../common/decorators/requiere-permiso.decorator';
import { SoloAutenticado } from '../../../common/decorators/solo-autenticado.decorator';
import { SesionActual } from '../../../common/decorators/sesion-actual.decorator';
import { Sesion } from '../../../common/contexto/contexto-request';
import {
  AsignarRolDto,
  QuitarRolDto,
  RegistroUsuarioDto,
  ValidarUsuarioDto,
} from '../dto/registro-usuario.dto';
import {
  ListarUsuariosQueryDto,
  PaginaUsuariosDto,
  RegistroRespuestaDto,
} from '../dto/usuario-respuesta.dto';
import { mapearUsuarioItem } from '../mappers/usuario.mapper';
import { UsuariosService } from '../services/usuarios.service';

@ApiTags('usuarios')
@Controller({ path: 'usuarios', version: '1' })
export class UsuariosController {
  constructor(private readonly service: UsuariosService) {}

  @Post('registro')
  @SoloAutenticado()
  @ApiOperation({ operationId: 'registrarUsuario' })
  @ApiCreatedResponse({ type: RegistroRespuestaDto })
  @ApiRespuestasProblema(400, 401, 403, 404, 409)
  async registrar(@Body() body: RegistroUsuarioDto): Promise<RegistroRespuestaDto> {
    return this.service.registrar(body);
  }

  @Get()
  @RequierePermiso('usuario.leer')
  @ApiOperation({ operationId: 'listarUsuarios' })
  @ApiOkResponse({ type: PaginaUsuariosDto })
  @ApiRespuestasProblema(400, 401, 403)
  async listar(
    @Query() query: ListarUsuariosQueryDto,
    @SesionActual() sesion: Sesion,
  ): Promise<PaginaUsuariosDto> {
    const pagina = await this.service.listar({
      estadoValidacion: query.estadoValidacion,
      limite: query.limite ?? 50,
      cursor: query.cursor,
    });
    return {
      datos: pagina.datos.map((u) => mapearUsuarioItem(u, sesion.roles)),
      siguienteCursor: pagina.siguienteCursor,
    };
  }

  @Post(':userId/validar')
  @HttpCode(204)
  @RequierePermiso('usuario.validar')
  @ApiOperation({ operationId: 'validarUsuario' })
  @ApiRespuestasProblema(400, 401, 403, 404)
  async validar(
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body() body: ValidarUsuarioDto,
  ): Promise<void> {
    await this.service.validar(userId, body);
  }

  @Post(':userId/roles')
  @HttpCode(204)
  @RequierePermiso('usuario.asignar_rol')
  @ApiOperation({ operationId: 'asignarRolUsuario' })
  @ApiRespuestasProblema(400, 401, 403, 404, 409, 422)
  async asignarRol(
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body() body: AsignarRolDto,
  ): Promise<void> {
    await this.service.asignarRol(userId, body.rol);
  }

  @Delete(':userId/roles/:rol')
  @HttpCode(204)
  @RequierePermiso('usuario.asignar_rol')
  @ApiOperation({ operationId: 'quitarRolUsuario' })
  @ApiRespuestasProblema(400, 401, 403, 404)
  async quitarRol(
    @Param('userId', ParseUUIDPipe) userId: string,
    @Param('rol') rol: string,
    @Body() body: QuitarRolDto,
  ): Promise<void> {
    await this.service.quitarRol(userId, rol, body?.motivo);
  }
}
