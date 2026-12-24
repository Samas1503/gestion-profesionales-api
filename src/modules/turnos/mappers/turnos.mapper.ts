import {
  BloqueoEntidad,
  FranjaEntidad,
  PacienteProfesionalResumenEntidad,
  ProfesionalAgendaEntidad,
  ReservaConfirmadaEntidad,
  TurnoAgendaEntidad,
} from '../entities/agenda.entity';
import {
  PacienteProfesionalResumenDto,
  ProfesionalAgendaDto,
  ReservaConfirmadaDto,
  TurnoAgendaDto,
} from '../dto/turnos.dto';
import { BloqueoDto, FranjaDto, HorarioSemanalDto } from '../dto/agenda.dto';

function minAHora(minutos: number): string {
  const h = Math.floor(minutos / 60);
  const m = minutos % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function mapearProfesionalAgenda(e: ProfesionalAgendaEntidad): ProfesionalAgendaDto {
  return { id: e.id, nombreCompleto: e.nombreCompleto };
}

export function mapearReserva(e: ReservaConfirmadaEntidad): ReservaConfirmadaDto {
  return {
    turnoId: e.turnoId,
    inicio: e.inicio,
    fin: e.fin,
    estado: e.estado,
    profesional: { id: e.profesional.id, nombreCompleto: e.profesional.nombreCompleto },
  };
}

export function mapearTurnoAgenda(e: TurnoAgendaEntidad): TurnoAgendaDto {
  return {
    id: e.id,
    inicio: e.inicio,
    fin: e.fin,
    estado: e.estado,
    origen: e.origen,
    profesionalId: e.profesionalId,
    paciente: {
      id: e.paciente.id,
      nombreCompleto: e.paciente.nombreCompleto,
      documentoTipo: e.paciente.documentoTipo,
      documentoNumero: e.paciente.documentoNumero,
    },
    telefonoContactoCargado: e.telefonoContactoCargado,
    fueraDeHorario: e.fueraDeHorario,
  };
}

export function mapearPacienteProfesional(
  e: PacienteProfesionalResumenEntidad,
): PacienteProfesionalResumenDto {
  return {
    id: e.id,
    nombreCompleto: e.nombreCompleto,
    documentoTipo: e.documentoTipo,
    documentoNumero: e.documentoNumero,
    telefonoContactoCargado: e.telefonoContactoCargado,
    totalTurnos: e.totalTurnos,
    ultimoTurnoEn: e.ultimoTurnoEn,
    proximoTurnoEn: e.proximoTurnoEn,
  };
}

export function mapearFranja(e: FranjaEntidad): FranjaDto {
  return {
    diaSemana: e.diaSemana,
    horaInicio: minAHora(e.horaInicioMin),
    horaFin: minAHora(e.horaFinMin),
    duracionTurnoMinutos: e.duracionTurnoMinutos,
    vigenciaDesde: e.vigenciaDesde ?? undefined,
    vigenciaHasta: e.vigenciaHasta ?? undefined,
  };
}

export function mapearHorarioSemanal(franjas: FranjaEntidad[]): HorarioSemanalDto {
  return { franjas: franjas.map(mapearFranja) };
}

export function mapearBloqueo(e: BloqueoEntidad): BloqueoDto {
  return { id: e.id, inicio: e.inicio, fin: e.fin, motivo: e.motivo };
}
