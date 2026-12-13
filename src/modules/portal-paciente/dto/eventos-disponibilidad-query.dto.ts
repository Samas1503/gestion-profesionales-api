import { ApiProperty } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';

/** HU-2.20: stream SSE de cambios de disponibilidad de un profesional. */
export class EventosDisponibilidadQueryDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  profesionalId!: string;
}
