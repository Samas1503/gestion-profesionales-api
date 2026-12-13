import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  UseFilters,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiRespuestasProblema } from '../../../common/decorators/api-respuestas-problema.decorator';
import { Limite } from '../../../common/decorators/limite.decorator';
import { Publico } from '../../../common/decorators/publico.decorator';
import { PortalActual } from '../decorators/portal-actual.decorator';
import { ReprogramarTurnoDto } from '../dto/reprogramar-turno.dto';
import { ListaTurnosPacienteDto, TurnoPacienteDto } from '../dto/respuestas.dto';
import { SesionPortal } from '../entities/portal-paciente.entity';
import { ErroresPortalFilter } from '../errors/errores-portal.filter';
import { PortalPacienteGuard } from '../guards/portal-paciente.guard';
import { mapearTurnoPaciente } from '../mappers/portal-paciente.mapper';
import { PortalPacienteService } from '../services/portal-paciente.service';

/**
 * HU-2.16/2.17: autogestión de turnos del paciente autenticado con el token de
 * portal (Bearer, 30 min). El documento sale SOLO del token: no hay parámetro
 * de documento y un turno de otro documento da el mismo 404 que uno inexistente.
 */
@ApiTags('portal-paciente')
@ApiBearerAuth()
@Controller({ path: 'publico/:tenantSlug/turnos/mios', version: '1' })
@Publico()
@UseGuards(PortalPacienteGuard)
@UseFilters(ErroresPortalFilter)
export class TurnosMiosController {
  constructor(private readonly service: PortalPacienteService) {}

  @Get()
  @Limite('reserva')
  @ApiOperation({ operationId: 'portalPacienteMios' })
  @ApiOkResponse({ type: ListaTurnosPacienteDto })
  @ApiRespuestasProblema(401, 404, 429)
  async listar(@PortalActual() sesion: SesionPortal): Promise<ListaTurnosPacienteDto> {
    const turnos = await this.service.turnosMios(sesion);
    return { datos: turnos.map(mapearTurnoPaciente) };
  }

  @Post(':turnoId/cancelar')
  @HttpCode(200)
  @Limite('reserva')
  @ApiOperation({ operationId: 'portalPacienteCancelar' })
  @ApiOkResponse({ type: TurnoPacienteDto })
  @ApiRespuestasProblema(400, 401, 404, 422, 429)
  async cancelar(
    @PortalActual() sesion: SesionPortal,
    @Param('turnoId', ParseUUIDPipe) turnoId: string,
  ): Promise<TurnoPacienteDto> {
    return mapearTurnoPaciente(await this.service.cancelarMio(sesion, turnoId));
  }

  @Post(':turnoId/reprogramar')
  @HttpCode(200)
  @Limite('reserva')
  @ApiOperation({ operationId: 'portalPacienteReprogramar' })
  @ApiOkResponse({ type: TurnoPacienteDto })
  @ApiRespuestasProblema(400, 401, 404, 409, 422, 429)
  async reprogramar(
    @PortalActual() sesion: SesionPortal,
    @Param('turnoId', ParseUUIDPipe) turnoId: string,
    @Body() dto: ReprogramarTurnoDto,
  ): Promise<TurnoPacienteDto> {
    return mapearTurnoPaciente(
      await this.service.reprogramarMio(sesion, turnoId, { inicio: dto.inicio, fin: dto.fin }),
    );
  }
}
