import { Controller, Get, Header, Param, ParseUUIDPipe, Query, UseFilters } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiRespuestasProblema } from '../../../common/decorators/api-respuestas-problema.decorator';
import { RequierePermiso } from '../../../common/decorators/requiere-permiso.decorator';
import { PaginacionQueryDto } from '../../../common/pagination/paginacion-query.dto';
import { AgendaProblemFilter } from '../errores/agenda-problem.filter';
import {
  ListarPacientesQueryDto,
  PaginaPacientesProfesionalDto,
  PaginaTurnosDto,
} from '../dto/turnos.dto';
import { mapearPacienteProfesional, mapearTurnoAgenda } from '../mappers/turnos.mapper';
import { TurnosService } from '../services/turnos.service';

/**
 * HU-2.9: turnos que un paciente comparte con el profesional del contexto.
 * Otros turnos del paciente con otros profesionales no aparecen ni revelan
 * existencia (mismo listado vacío que para un paciente inexistente).
 */
@ApiTags('pacientes')
@Controller({ path: 'pacientes', version: '1' })
@UseFilters(AgendaProblemFilter)
export class PacientesController {
  constructor(private readonly service: TurnosService) {}

  @Get()
  @RequierePermiso('paciente.leer')
  @ApiOperation({ operationId: 'listMisPacientes' })
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: PaginaPacientesProfesionalDto })
  @ApiRespuestasProblema(400, 401, 403)
  async listar(@Query() query: ListarPacientesQueryDto): Promise<PaginaPacientesProfesionalDto> {
    const pagina = await this.service.pacientesProfesional({
      q: query.q,
      limite: query.limite ?? 50,
      cursor: query.cursor,
    });
    return {
      datos: pagina.datos.map(mapearPacienteProfesional),
      siguienteCursor: pagina.siguienteCursor,
    };
  }

  @Get(':pacienteId/turnos')
  @RequierePermiso('paciente.leer')
  @ApiOperation({ operationId: 'listTurnosPaciente' })
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: PaginaTurnosDto })
  @ApiRespuestasProblema(400, 401, 403)
  async turnosDePaciente(
    @Param('pacienteId', ParseUUIDPipe) pacienteId: string,
    @Query() query: PaginacionQueryDto,
  ): Promise<PaginaTurnosDto> {
    const pagina = await this.service.turnosDePaciente(pacienteId, {
      limite: query.limite ?? 50,
      cursor: query.cursor,
    });
    return {
      datos: pagina.datos.map(mapearTurnoAgenda),
      siguienteCursor: pagina.siguienteCursor,
    };
  }
}
