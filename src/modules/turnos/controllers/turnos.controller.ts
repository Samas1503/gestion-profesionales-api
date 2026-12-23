import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseFilters,
} from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiRespuestasProblema } from '../../../common/decorators/api-respuestas-problema.decorator';
import { Idempotente } from '../../../common/decorators/idempotente.decorator';
import { RequierePermiso } from '../../../common/decorators/requiere-permiso.decorator';
import { AgendaProblemFilter } from '../errores/agenda-problem.filter';
import {
  CrearTurnoManualDto,
  ListarTurnosQueryDto,
  PaginaTurnosDto,
  ReprogramarTurnoDto,
  TurnoAgendaDto,
} from '../dto/turnos.dto';
import { mapearTurnoAgenda } from '../mappers/turnos.mapper';
import { TurnosService } from '../services/turnos.service';

/**
 * Agenda autenticada (HU-2.6 a HU-2.9): el profesional solo ve y opera los
 * turnos propios; presidencia/secretaria leen con turno.leer (RN-2.27) pero
 * nunca escriben. Cualquier turno ajeno o inexistente es el mismo 404.
 */
@ApiTags('turnos')
@Controller({ path: 'turnos', version: '1' })
@UseFilters(AgendaProblemFilter)
export class TurnosController {
  constructor(private readonly service: TurnosService) {}

  @Get()
  @RequierePermiso('turno.leer')
  @ApiOperation({ operationId: 'listTurnos' })
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: PaginaTurnosDto })
  @ApiRespuestasProblema(400, 401, 403)
  async listar(@Query() query: ListarTurnosQueryDto): Promise<PaginaTurnosDto> {
    const pagina = await this.service.listar({
      profesionalId: query.profesionalId,
      desde: query.desde,
      hasta: query.hasta,
      estado: query.estado,
      limite: query.limite ?? 50,
      cursor: query.cursor,
    });
    return {
      datos: pagina.datos.map(mapearTurnoAgenda),
      siguienteCursor: pagina.siguienteCursor,
    };
  }

  @Post()
  @RequierePermiso('turno.crear')
  @Idempotente({ requerida: false })
  @ApiOperation({ operationId: 'createTurnoManual' })
  @Header('Cache-Control', 'no-store')
  @ApiCreatedResponse({ type: TurnoAgendaDto })
  @ApiRespuestasProblema(400, 401, 403, 409, 422)
  async crearManual(@Body() body: CrearTurnoManualDto): Promise<TurnoAgendaDto> {
    return mapearTurnoAgenda(await this.service.crearManual(body));
  }

  @Get(':turnoId')
  @RequierePermiso('turno.leer')
  @ApiOperation({ operationId: 'getTurno' })
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: TurnoAgendaDto })
  @ApiRespuestasProblema(400, 401, 403, 404)
  async obtener(@Param('turnoId', ParseUUIDPipe) turnoId: string): Promise<TurnoAgendaDto> {
    return mapearTurnoAgenda(await this.service.obtener(turnoId));
  }

  @Post(':turnoId/confirmar')
  @HttpCode(200)
  @RequierePermiso('turno.actualizar')
  @ApiOperation({ operationId: 'confirmTurno' })
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: TurnoAgendaDto })
  @ApiRespuestasProblema(400, 401, 403, 404, 422)
  async confirmar(@Param('turnoId', ParseUUIDPipe) turnoId: string): Promise<TurnoAgendaDto> {
    return mapearTurnoAgenda(await this.service.confirmar(turnoId));
  }

  @Post(':turnoId/cancelar')
  @HttpCode(200)
  @RequierePermiso('turno.actualizar')
  @ApiOperation({ operationId: 'cancelTurno' })
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: TurnoAgendaDto })
  @ApiRespuestasProblema(400, 401, 403, 404, 422)
  async cancelar(@Param('turnoId', ParseUUIDPipe) turnoId: string): Promise<TurnoAgendaDto> {
    return mapearTurnoAgenda(await this.service.cancelar(turnoId));
  }

  @Post(':turnoId/reprogramar')
  @HttpCode(200)
  @RequierePermiso('turno.actualizar')
  @ApiOperation({ operationId: 'rescheduleTurno' })
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: TurnoAgendaDto })
  @ApiRespuestasProblema(400, 401, 403, 404, 409, 422)
  async reprogramar(
    @Param('turnoId', ParseUUIDPipe) turnoId: string,
    @Body() body: ReprogramarTurnoDto,
  ): Promise<TurnoAgendaDto> {
    return mapearTurnoAgenda(await this.service.reprogramar(turnoId, body));
  }
}
