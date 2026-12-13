import {
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Post,
  Query,
  Res,
  UseFilters,
} from '@nestjs/common';
import { ApiNoContentResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiRespuestasProblema } from '../../../common/decorators/api-respuestas-problema.decorator';
import { Limite } from '../../../common/decorators/limite.decorator';
import { Publico } from '../../../common/decorators/publico.decorator';
import { RequierePermiso } from '../../../common/decorators/requiere-permiso.decorator';
import { ConexionCalendarioDto, InicioConexionCalendarioDto } from '../dto/calendario.dto';
import { CalendarioProblemFilter } from '../errores/calendario-problem.filter';
import { ConexionCalendarioService } from '../services/conexion-calendario.service';
import { OauthCalendarioService } from '../services/oauth-calendario.service';

type RespuestaRedirect = { redirect: (url: string) => void };

/**
 * Integración Google Calendar del profesional (anexo §11).
 *
 * - `GET/POST/DELETE /v1/agenda/calendario/conexion`: estado, inicio del flujo
 *   OAuth y desconexión — solo `integracion.conectar` con alcance propio.
 * - `GET /v1/agenda/calendario/google/callback`: público porque llega como
 *   redirección del navegador desde Google; nunca devuelve Problem Details ni
 *   acepta `returnUrl`: siempre 302 hacia la URL configurada del frontend con
 *   un resultado opaco (`calendario=conectado|error`).
 *
 * Cabeceras de privacidad: el inicio responde `Cache-Control: no-store` porque
 * devuelve la URL con `state`; el callback agrega `Referrer-Policy:
 * no-referrer` para no propagar la URL con `code`/`state` (§4.2).
 */
@ApiTags('agenda')
@Controller({ path: 'agenda/calendario', version: '1' })
@UseFilters(CalendarioProblemFilter)
export class CalendarioController {
  constructor(
    private readonly conexion: ConexionCalendarioService,
    private readonly oauth: OauthCalendarioService,
  ) {}

  @Get('conexion')
  @RequierePermiso('integracion.conectar')
  @ApiOperation({
    operationId: 'estadoConexionCalendario',
    summary: 'Estado de la conexión Google Calendar del profesional autenticado',
  })
  @ApiOkResponse({ type: ConexionCalendarioDto })
  @ApiRespuestasProblema(401, 403, 429, 500)
  async estado(): Promise<ConexionCalendarioDto> {
    return this.conexion.estado();
  }

  @Post('conexion')
  @HttpCode(200)
  @RequierePermiso('integracion.conectar')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    operationId: 'iniciarConexionCalendario',
    summary: 'Inicia el flujo OAuth de Google Calendar para el profesional',
  })
  @ApiOkResponse({ type: InicioConexionCalendarioDto })
  @ApiRespuestasProblema(401, 403, 409, 429, 500, 503)
  async iniciar(): Promise<InicioConexionCalendarioDto> {
    return this.conexion.iniciar();
  }

  @Delete('conexion')
  @RequierePermiso('integracion.conectar')
  @HttpCode(204)
  @ApiOperation({
    operationId: 'desconectarCalendario',
    summary: 'Desconecta Google Calendar (idempotente); revoca el token en best effort',
  })
  @ApiNoContentResponse({ description: 'Desconectada o sin conexión (idempotente)' })
  @ApiRespuestasProblema(401, 403, 429, 500)
  async desconectar(): Promise<void> {
    return this.conexion.desconectar();
  }

  @Get('google/callback')
  @Publico()
  @Limite('webhook')
  @Header('Cache-Control', 'no-store')
  @Header('Referrer-Policy', 'no-referrer')
  @ApiOperation({
    operationId: 'callbackGoogleCalendario',
    summary: 'Callback OAuth de Google (público; siempre redirige al frontend configurado)',
  })
  async callback(
    @Res() res: RespuestaRedirect,
    @Query('code') code?: string,
    @Query('state') state?: string,
    @Query('error') error?: string,
  ): Promise<void> {
    const resultado = await this.oauth.procesarCallback({ code, state, error });
    res.redirect(this.oauth.urlResultado(resultado));
  }
}
