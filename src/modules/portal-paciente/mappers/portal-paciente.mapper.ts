import { AccionTurnoResultado, TurnoPacienteEntidad } from '../entities/portal-paciente.entity';
import { AccionTurnoResultadoDto, TurnoPacienteDto } from '../dto/respuestas.dto';

export function mapearTurnoPaciente(e: TurnoPacienteEntidad): TurnoPacienteDto {
  return {
    id: e.id,
    inicio: e.inicio,
    fin: e.fin,
    estado: e.estado,
    profesional: { id: e.profesionalId, nombreCompleto: e.profesionalNombre },
  };
}

export function mapearAccion(e: AccionTurnoResultado): AccionTurnoResultadoDto {
  return { ...e };
}
