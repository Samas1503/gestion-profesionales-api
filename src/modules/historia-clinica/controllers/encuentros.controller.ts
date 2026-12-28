import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiRespuestasProblema } from '../../../common/decorators/api-respuestas-problema.decorator';
import { RequierePermiso } from '../../../common/decorators/requiere-permiso.decorator';
import { SesionActual } from '../../../common/decorators/sesion-actual.decorator';
import { Sesion } from '../../../common/contexto/contexto-request';
import { EncuentrosService } from '../services/encuentros.service';
import { CrearEvolucionDto, GuardarRespuestasDto } from '../dto/clinica.dto';

/** Ciclo de vida del encuentro: lectura, guardado parcial en borrador, cierre
 * transaccional con invariante CIE-10 y evoluciones posteriores (HU-4.9 a 4.12). */
@ApiTags('encuentros')
@Controller({ path: 'encuentros', version: '1' })
export class EncuentrosController {
  constructor(private readonly encuentros: EncuentrosService) {}

  @Get(':encuentroId')
  @RequierePermiso('historia.leer')
  @ApiOperation({ operationId: 'getEncuentro' })
  @Header('Cache-Control', 'no-store')
  @ApiRespuestasProblema(401, 403, 404)
  obtener(
    @Param('encuentroId', ParseUUIDPipe) encuentroId: string,
    @SesionActual() sesion: Sesion,
  ) {
    return this.encuentros.obtenerEncuentro(encuentroId, sesion);
  }

  @Put(':encuentroId/respuestas')
  @RequierePermiso('historia.escribir')
  @ApiOperation({ operationId: 'putRespuestas' })
  @Header('Cache-Control', 'no-store')
  @ApiRespuestasProblema(400, 401, 403, 404, 409, 422)
  guardarRespuestas(
    @Param('encuentroId', ParseUUIDPipe) encuentroId: string,
    @Body() body: GuardarRespuestasDto,
    @SesionActual() sesion: Sesion,
  ) {
    return this.encuentros.guardarRespuestas(encuentroId, body, sesion);
  }

  @Post(':encuentroId/cerrar')
  @HttpCode(200)
  @RequierePermiso('historia.escribir')
  @ApiOperation({ operationId: 'cerrarEncuentro' })
  @Header('Cache-Control', 'no-store')
  @ApiRespuestasProblema(400, 401, 403, 404, 409, 422)
  cerrar(@Param('encuentroId', ParseUUIDPipe) encuentroId: string, @SesionActual() sesion: Sesion) {
    return this.encuentros.cerrarEncuentro(encuentroId, sesion);
  }

  @Post(':encuentroId/evoluciones')
  @RequierePermiso('historia.escribir')
  @ApiOperation({ operationId: 'createEvolucion' })
  @Header('Cache-Control', 'no-store')
  @ApiRespuestasProblema(400, 401, 403, 404, 409, 422)
  evolucionar(
    @Param('encuentroId', ParseUUIDPipe) encuentroId: string,
    @Body() body: CrearEvolucionDto,
    @SesionActual() sesion: Sesion,
  ) {
    return this.encuentros.crearEvolucion(encuentroId, body, sesion);
  }
}
