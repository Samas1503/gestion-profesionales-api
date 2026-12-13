import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  UseFilters,
} from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiRespuestasProblema } from '../../../common/decorators/api-respuestas-problema.decorator';
import { RequierePermiso } from '../../../common/decorators/requiere-permiso.decorator';
import { AgendaProblemFilter } from '../errores/agenda-problem.filter';
import {
  BloqueoAltaDto,
  BloqueoDto,
  HorarioSemanalDto,
  ListarBloqueosQueryDto,
  PaginaBloqueosDto,
} from '../dto/agenda.dto';
import { mapearBloqueo, mapearHorarioSemanal } from '../mappers/turnos.mapper';
import { AgendaService } from '../services/agenda.service';

/**
 * Agenda propia del profesional (HU-2.10 a HU-2.13): franjas de horario y
 * bloqueos siempre del legajo vinculado a la sesión. Los PUT de horarios
 * reemplazan el conjunto completo y nunca tocan los turnos (RN-2.9).
 */
@ApiTags('agenda')
@Controller({ path: 'agenda', version: '1' })
@UseFilters(AgendaProblemFilter)
export class AgendaController {
  constructor(private readonly service: AgendaService) {}

  @Get('horarios')
  @RequierePermiso('horario.leer')
  @ApiOperation({ operationId: 'listHorarios' })
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: HorarioSemanalDto })
  @ApiRespuestasProblema(401, 403)
  async horarios(): Promise<HorarioSemanalDto> {
    return mapearHorarioSemanal(await this.service.horarios());
  }

  @Put('horarios')
  @RequierePermiso('horario.actualizar')
  @ApiOperation({ operationId: 'replaceHorarios' })
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: HorarioSemanalDto })
  @ApiRespuestasProblema(400, 401, 403)
  async reemplazarHorarios(@Body() body: HorarioSemanalDto): Promise<HorarioSemanalDto> {
    return mapearHorarioSemanal(await this.service.reemplazarHorarios(body));
  }

  @Get('bloqueos')
  @RequierePermiso('bloqueo.leer')
  @ApiOperation({ operationId: 'listBloqueos' })
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: PaginaBloqueosDto })
  @ApiRespuestasProblema(400, 401, 403)
  async listarBloqueos(@Query() query: ListarBloqueosQueryDto): Promise<PaginaBloqueosDto> {
    const pagina = await this.service.listarBloqueos({
      limite: query.limite ?? 50,
      cursor: query.cursor,
    });
    return {
      datos: pagina.datos.map(mapearBloqueo),
      siguienteCursor: pagina.siguienteCursor,
    };
  }

  @Post('bloqueos')
  @RequierePermiso('bloqueo.crear')
  @ApiOperation({ operationId: 'createBloqueo' })
  @Header('Cache-Control', 'no-store')
  @ApiCreatedResponse({ type: BloqueoDto })
  @ApiRespuestasProblema(400, 401, 403, 409)
  async crearBloqueo(@Body() body: BloqueoAltaDto): Promise<BloqueoDto> {
    return mapearBloqueo(
      await this.service.crearBloqueo({
        inicio: body.inicio,
        fin: body.fin,
        motivo: body.motivo,
      }),
    );
  }

  @Delete('bloqueos/:bloqueoId')
  @HttpCode(204)
  @RequierePermiso('bloqueo.eliminar')
  @ApiOperation({ operationId: 'deleteBloqueo' })
  @Header('Cache-Control', 'no-store')
  @ApiRespuestasProblema(400, 401, 403, 404)
  async borrarBloqueo(@Param('bloqueoId', ParseUUIDPipe) bloqueoId: string): Promise<void> {
    await this.service.borrarBloqueo(bloqueoId);
  }
}
