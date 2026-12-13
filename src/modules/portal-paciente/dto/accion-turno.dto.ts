import { ApiProperty } from '@nestjs/swagger';
import { IsISO8601, IsOptional } from 'class-validator';

/**
 * HU-2.18/2.19: cuerpo opcional del enlace firmado. Vacío en una acción
 * 'reprogramar' devuelve el estado actual + profesionalId (primera llamada);
 * con inicio+fin intenta la reprogramación.
 */
export class AccionTurnoDto {
  @ApiProperty({ required: false, example: '2026-01-05T13:00:00.000Z' })
  @IsOptional()
  @IsISO8601()
  inicio?: string;

  @ApiProperty({ required: false, example: '2026-01-05T13:30:00.000Z' })
  @IsOptional()
  @IsISO8601()
  fin?: string;
}
