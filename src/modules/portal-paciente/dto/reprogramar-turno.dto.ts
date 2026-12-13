import { ApiProperty } from '@nestjs/swagger';
import { IsISO8601 } from 'class-validator';

/** HU-2.17: nuevo intervalo del turno (debe ser un hueco exacto de disponibilidad). */
export class ReprogramarTurnoDto {
  @ApiProperty({ example: '2026-01-05T13:00:00.000Z' })
  @IsISO8601()
  inicio!: string;

  @ApiProperty({ example: '2026-01-05T13:30:00.000Z' })
  @IsISO8601()
  fin!: string;
}
