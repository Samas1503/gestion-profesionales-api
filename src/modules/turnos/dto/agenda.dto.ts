import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsDateString,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { PaginacionQueryDto } from '../../../common/pagination/paginacion-query.dto';

/**
 * HH:MM en la zona del tenant. horaInicio admite 00:00–23:59; horaFin también
 * admite 24:00 para cerrar la franja en medianoche.
 */
const HORA_INICIO = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;
const HORA_FIN = /^(([01][0-9]|2[0-3]):[0-5][0-9]|24:00)$/;

/** Franja semanal de atención (HU-2.10/2.11). diaSemana: 1 lunes … 7 domingo. */
export class FranjaDto {
  @ApiProperty({ minimum: 1, maximum: 7, example: 1 })
  @IsInt()
  @Min(1)
  @Max(7)
  diaSemana!: number;

  @ApiProperty({ example: '09:00', pattern: 'HH:MM' })
  @Matches(HORA_INICIO)
  horaInicio!: string;

  @ApiProperty({ example: '17:00', pattern: 'HH:MM o 24:00' })
  @Matches(HORA_FIN)
  horaFin!: string;

  @ApiProperty({ minimum: 5, maximum: 240, example: 30 })
  @IsInt()
  @Min(5)
  @Max(240)
  duracionTurnoMinutos!: number;

  @ApiPropertyOptional({ format: 'date' })
  @IsOptional()
  @IsDateString()
  vigenciaDesde?: string;

  @ApiPropertyOptional({ format: 'date' })
  @IsOptional()
  @IsDateString()
  vigenciaHasta?: string;
}

/** HU-2.10/2.11: conjunto completo de franjas (PUT reemplaza el total). */
export class HorarioSemanalDto {
  @ApiProperty({ type: [FranjaDto] })
  @IsArray()
  @ArrayMaxSize(70)
  @ValidateNested({ each: true })
  @Type(() => FranjaDto)
  franjas!: FranjaDto[];
}

/** HU-2.12: alta de un intervalo no atendible. */
export class BloqueoAltaDto {
  @ApiProperty({ format: 'date-time' })
  @IsISO8601()
  inicio!: string;

  @ApiProperty({ format: 'date-time' })
  @IsISO8601()
  fin!: string;

  @ApiPropertyOptional({ maxLength: 200 })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  motivo?: string;
}

export class BloqueoDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'date-time' })
  inicio!: string;

  @ApiProperty({ format: 'date-time' })
  fin!: string;

  @ApiProperty({ nullable: true })
  motivo!: string | null;
}

export class PaginaBloqueosDto {
  @ApiProperty({ type: [BloqueoDto] })
  datos!: BloqueoDto[];

  @ApiProperty({ nullable: true })
  siguienteCursor!: string | null;
}

export class ListarBloqueosQueryDto extends PaginacionQueryDto {}
