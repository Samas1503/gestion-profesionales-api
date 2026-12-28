import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseFilters,
} from '@nestjs/common';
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
import { HistoriasService } from '../../historia-clinica/services/historias.service';
import { SesionActual } from '../../../common/decorators/sesion-actual.decorator';
import { Sesion } from '../../../common/contexto/contexto-request';
import { ActualizarPacienteDto, CrearPacienteDto } from '../../historia-clinica/dto/clinica.dto';

/**
 * HU-2.9: turnos que un paciente comparte con el profesional del contexto.
 * Otros turnos del paciente con otros profesionales no aparecen ni revelan
 * existencia (mismo listado vacío que para un paciente inexistente).
 */
@ApiTags('pacientes')
@Controller({ path: 'pacientes', version: '1' })
@UseFilters(AgendaProblemFilter)
export class PacientesController {
  constructor(
    private readonly service: TurnosService,
    private readonly historiasClinicas: HistoriasService,
  ) {}

  @Get()
  @RequierePermiso('paciente.leer')
  @ApiOperation({ operationId: 'listMisPacientes' })
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: PaginaPacientesProfesionalDto })
  @ApiRespuestasProblema(400, 401, 403)
  async listar(@Query() query: ListarPacientesQueryDto): Promise<unknown> {
    // Búsqueda exacta de la interfaz clínica (etapa 4, RN-4.9/PA-4.13): con
    // documentoTipo+documentoNumero devuelve a lo sumo un resultado y nunca
    // contenido clínico. Sin esos filtros conserva el comportamiento de agenda.
    if (query.documentoTipo && query.documentoNumero) {
      const datos = await this.historiasClinicas.buscarPacienteExacto({
        documentoTipo: query.documentoTipo,
        documentoNumero: query.documentoNumero,
      });
      return { datos, siguienteCursor: null };
    }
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

  /** HU-4.1: alta clínica del paciente (RN-4.9); duplicado → 409 PACIENTE_EXISTENTE. */
  @Post()
  @RequierePermiso('paciente.crear')
  @ApiOperation({ operationId: 'createPaciente' })
  @Header('Cache-Control', 'no-store')
  @ApiRespuestasProblema(400, 401, 403, 409)
  crearPaciente(@Body() body: CrearPacienteDto) {
    return this.historiasClinicas.crearPaciente(body);
  }

  /** Actualización de datos básicos del paciente por el profesional vinculado. */
  @Patch(':pacienteId')
  @RequierePermiso('paciente.actualizar')
  @ApiOperation({ operationId: 'updatePaciente' })
  @Header('Cache-Control', 'no-store')
  @ApiRespuestasProblema(400, 401, 403, 404)
  actualizarPaciente(
    @Param('pacienteId', ParseUUIDPipe) pacienteId: string,
    @Body() body: ActualizarPacienteDto,
    @SesionActual() sesion: Sesion,
  ) {
    return this.historiasClinicas.actualizarPaciente(pacienteId, body, sesion);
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
