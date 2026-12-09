import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsISO8601, IsOptional, IsString, IsUUID, Matches } from 'class-validator';
import { PaginacionQueryDto } from '../../../common/pagination/paginacion-query.dto';

export class AuditoriaQueryDto extends PaginacionQueryDto {
  @ApiPropertyOptional({ description: 'Desde (ISO 8601 con zona)' })
  @IsOptional()
  @IsISO8601()
  desde?: string;

  @ApiPropertyOptional({ description: 'Hasta (ISO 8601 con zona)' })
  @IsOptional()
  @IsISO8601()
  hasta?: string;

  @ApiPropertyOptional({ description: 'Filtra por actor' })
  @IsOptional()
  @IsUUID()
  userId?: string;

  @ApiPropertyOptional({ description: 'Acción exacta, por ejemplo profesional.actualizar' })
  @IsOptional()
  @Matches(/^[a-z_]+\.[a-z_]+$/)
  accion?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  recursoTipo?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  recursoId?: string;

  @ApiPropertyOptional({ enum: ['exito', 'denegado', 'fallido', 'error'] })
  @IsOptional()
  @IsIn(['exito', 'denegado', 'fallido', 'error'])
  resultado?: 'exito' | 'denegado' | 'fallido' | 'error';

  @ApiPropertyOptional({ description: 'Dirección IP de la fila de solicitud' })
  @IsOptional()
  @IsString()
  ip?: string;
}
