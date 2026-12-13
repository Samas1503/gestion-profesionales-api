import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsISO8601, IsOptional } from 'class-validator';
import { PaginacionQueryDto } from '../../../common/pagination/paginacion-query.dto';
import { ESTADOS_NOTIFICACION, EstadoNotificacion } from '../entities/notificacion.entity';

/** DTO `Notificacion` de la spec §7. `destino`, `payload` y `ultimo_error` crudo nunca salen. */
export class NotificacionDto {
  @ApiProperty()
  id!: string;

  @ApiProperty({ nullable: true })
  turnoId!: string | null;

  @ApiProperty({ enum: ['whatsapp', 'email'] })
  canal!: string;

  @ApiProperty()
  plantilla!: string;

  @ApiProperty({ format: 'date-time' })
  programadaPara!: string;

  @ApiProperty({ enum: ESTADOS_NOTIFICACION })
  estado!: string;

  @ApiProperty()
  intentos!: number;

  @ApiProperty({ nullable: true, format: 'date-time' })
  enviadaEn!: string | null;

  @ApiProperty({ nullable: true, description: 'Código de error sin datos personales' })
  ultimoErrorCodigo!: string | null;
}

export class PaginaNotificacionesDto {
  @ApiProperty({ type: [NotificacionDto] })
  datos!: NotificacionDto[];

  @ApiProperty({ nullable: true })
  siguienteCursor!: string | null;
}

export class ListarNotificacionesQueryDto extends PaginacionQueryDto {
  @ApiPropertyOptional({ enum: ESTADOS_NOTIFICACION })
  @IsOptional()
  @IsIn(ESTADOS_NOTIFICACION)
  estado?: EstadoNotificacion;

  @ApiPropertyOptional({ format: 'date-time' })
  @IsOptional()
  @IsISO8601()
  desde?: string;

  @ApiPropertyOptional({ format: 'date-time' })
  @IsOptional()
  @IsISO8601()
  hasta?: string;
}
