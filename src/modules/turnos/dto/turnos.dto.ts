import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsISO8601, IsOptional, IsString, IsUUID, Length, MaxLength } from 'class-validator';
import { PaginacionQueryDto } from '../../../common/pagination/paginacion-query.dto';
import { ESTADOS_TURNO, EstadoTurno } from '../entities/agenda.entity';

/** HU-2.1: profesional habilitado con agenda vigente (payload público mínimo). */
export class ProfesionalAgendaDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  nombreCompleto!: string;
}

export class PaginaProfesionalesAgendaDto {
  @ApiProperty({ type: [ProfesionalAgendaDto] })
  datos!: ProfesionalAgendaDto[];

  @ApiProperty({ nullable: true })
  siguienteCursor!: string | null;
}

export class HuecoDto {
  @ApiProperty({ format: 'date-time' })
  inicio!: string;

  @ApiProperty({ format: 'date-time' })
  fin!: string;
}

/** HU-2.2: zona IANA del tenant y los huecos libres calculados. */
export class DisponibilidadDto {
  @ApiProperty({ example: 'America/Argentina/Jujuy' })
  zonaHoraria!: string;

  @ApiProperty({ type: [HuecoDto] })
  huecos!: HuecoDto[];
}

export class DisponibilidadQueryDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  profesionalId!: string;

  /** Fecha (YYYY-MM-DD) o instante ISO 8601; una fecha sola cubre el día entero. */
  @ApiProperty({ example: '2026-12-15' })
  @IsISO8601()
  desde!: string;

  @ApiProperty({ example: '2026-12-20' })
  @IsISO8601()
  hasta!: string;
}

/** HU-2.3: cuerpo de la reserva pública por DNI. */
export class ReservaDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  profesionalId!: string;

  @ApiPropertyOptional({ default: 'DNI', description: 'Se normaliza a mayúsculas' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  documentoTipo?: string;

  /** RN-2.5: para DNI se aceptan puntos/espacios y se normaliza a dígitos. */
  @ApiProperty({ example: '30.123.456' })
  @IsString()
  @Length(1, 30)
  documentoNumero!: string;

  @ApiPropertyOptional({ minLength: 2, maxLength: 200 })
  @IsOptional()
  @IsString()
  @Length(2, 200)
  nombreCompleto?: string;

  /** E.164 con o sin espacios/guiones; se normaliza antes de guardar. */
  @ApiPropertyOptional({ example: '+5493884000000' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  telefono?: string;

  /** Extremos del hueco exacto devuelto por la disponibilidad. */
  @ApiProperty({ format: 'date-time' })
  @IsISO8601()
  inicio!: string;

  @ApiProperty({ format: 'date-time' })
  @IsISO8601()
  fin!: string;
}

export const ESTADOS_INICIALES_TURNO_MANUAL = ['nuevo', 'confirmado'] as const;
export type EstadoInicialTurnoManual = (typeof ESTADOS_INICIALES_TURNO_MANUAL)[number];

/**
 * Alta manual del profesional autenticado: el profesional sale siempre de la
 * sesión y el intervalo no exige ser un hueco público; si cae fuera de la franja
 * vigente se marca en la respuesta sin bloquear el alta.
 */
export class CrearTurnoManualDto {
  @ApiPropertyOptional({ default: 'DNI', description: 'Se normaliza a mayúsculas' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  documentoTipo?: string;

  /** RN-2.5: para DNI se aceptan puntos/espacios y se normaliza a dígitos. */
  @ApiProperty({ example: '30.123.456' })
  @IsString()
  @Length(1, 30)
  documentoNumero!: string;

  @ApiPropertyOptional({
    minLength: 2,
    maxLength: 200,
    description: 'Obligatorio cuando el documento todavía no tiene turnos con este profesional',
  })
  @IsOptional()
  @IsString()
  @Length(2, 200)
  nombreCompleto?: string;

  /** E.164 con o sin espacios/guiones; se normaliza antes de guardar. */
  @ApiPropertyOptional({ example: '+5493884000000' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  telefono?: string;

  @ApiProperty({ format: 'date-time' })
  @IsISO8601()
  inicio!: string;

  @ApiProperty({ format: 'date-time' })
  @IsISO8601()
  fin!: string;

  @ApiPropertyOptional({
    enum: ESTADOS_INICIALES_TURNO_MANUAL,
    default: 'nuevo',
    description: '`reservado` no se asigna por la convención vigente RN-2.9',
  })
  @IsOptional()
  @IsIn(ESTADOS_INICIALES_TURNO_MANUAL)
  estadoInicial?: EstadoInicialTurnoManual;
}

export class ProfesionalReservaDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  nombreCompleto!: string;
}

export class ReservaConfirmadaDto {
  @ApiProperty({ format: 'uuid' })
  turnoId!: string;

  @ApiProperty({ format: 'date-time' })
  inicio!: string;

  @ApiProperty({ format: 'date-time' })
  fin!: string;

  @ApiProperty({ enum: ESTADOS_TURNO })
  estado!: EstadoTurno;

  @ApiProperty({ type: ProfesionalReservaDto })
  profesional!: ProfesionalReservaDto;
}

export class PacienteAgendaDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ nullable: true })
  nombreCompleto!: string | null;

  @ApiProperty()
  documentoTipo!: string;

  @ApiProperty()
  documentoNumero!: string;
}

/** Resumen del paciente que ya comparte agenda con el profesional autenticado. */
export class PacienteProfesionalResumenDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ nullable: true })
  nombreCompleto!: string | null;

  @ApiProperty()
  documentoTipo!: string;

  @ApiProperty()
  documentoNumero!: string;

  @ApiProperty({ description: 'True si hay teléfono de contacto cargado; nunca el número' })
  telefonoContactoCargado!: boolean;

  @ApiProperty({ description: 'Turnos no eliminados con este profesional, incluidos cancelados' })
  totalTurnos!: number;

  @ApiProperty({
    nullable: true,
    format: 'date-time',
    description: 'Inicio del último turno vigente pasado o en curso con este profesional',
  })
  ultimoTurnoEn!: string | null;

  @ApiProperty({
    nullable: true,
    format: 'date-time',
    description: 'Inicio del próximo turno vigente futuro con este profesional',
  })
  proximoTurnoEn!: string | null;
}

export class PaginaPacientesProfesionalDto {
  @ApiProperty({ type: [PacienteProfesionalResumenDto] })
  datos!: PacienteProfesionalResumenDto[];

  @ApiProperty({ nullable: true })
  siguienteCursor!: string | null;
}

export class ListarPacientesQueryDto extends PaginacionQueryDto {
  @ApiPropertyOptional({
    description:
      'Búsqueda parcial insensible a mayúsculas y acentos por nombre o documento; puntos/espacios del documento se ignoran',
    maxLength: 100,
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({
    description:
      'Búsqueda exacta clínica (etapa 4): junto con documentoNumero devuelve a lo sumo un paciente',
    example: 'DNI',
  })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  documentoTipo?: string;

  @ApiPropertyOptional({
    description: 'Búsqueda exacta clínica (etapa 4): número de documento exacto',
    example: '00000000',
  })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  documentoNumero?: string;
}

/** Turno en la agenda del profesional (HU-2.6, HU-2.9). */
export class TurnoAgendaDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'date-time' })
  inicio!: string;

  @ApiProperty({ format: 'date-time' })
  fin!: string;

  @ApiProperty({ enum: ESTADOS_TURNO })
  estado!: EstadoTurno;

  @ApiProperty({ enum: ['web', 'whatsapp', 'admin'] })
  origen!: string;

  @ApiProperty({ format: 'uuid' })
  profesionalId!: string;

  @ApiProperty({ type: PacienteAgendaDto })
  paciente!: PacienteAgendaDto;

  @ApiProperty({ description: 'True si hay teléfono de contacto cargado; nunca el número' })
  telefonoContactoCargado!: boolean;

  @ApiProperty({ description: 'RN-2.11: quedó fuera de la franja vigente de horarios' })
  fueraDeHorario!: boolean;
}

export class PaginaTurnosDto {
  @ApiProperty({ type: [TurnoAgendaDto] })
  datos!: TurnoAgendaDto[];

  @ApiProperty({ nullable: true })
  siguienteCursor!: string | null;
}

export class ListarTurnosQueryDto extends PaginacionQueryDto {
  @ApiPropertyOptional({ format: 'uuid', description: 'Solo presidencia/secretaria' })
  @IsOptional()
  @IsUUID()
  profesionalId?: string;

  /** Instantaneo ISO 8601: turnos que se solapan con la ventana [desde, hasta). */
  @ApiPropertyOptional({ format: 'date-time' })
  @IsOptional()
  @IsISO8601()
  desde?: string;

  @ApiPropertyOptional({ format: 'date-time' })
  @IsOptional()
  @IsISO8601()
  hasta?: string;

  @ApiPropertyOptional({ enum: ESTADOS_TURNO })
  @IsOptional()
  @IsIn(ESTADOS_TURNO)
  estado?: EstadoTurno;
}

/** HU-2.8: nuevo intervalo destino de la reprogramación. */
export class ReprogramarTurnoDto {
  @ApiProperty({ format: 'date-time' })
  @IsISO8601()
  inicio!: string;

  @ApiProperty({ format: 'date-time' })
  @IsISO8601()
  fin!: string;
}
