import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';
import { CONTEXTOS_ARCHIVO, ContextoArchivo } from '../entities/archivo.entity';

export class ListarArchivosQueryDto {
  @ApiPropertyOptional({ enum: CONTEXTOS_ARCHIVO })
  @IsOptional()
  @IsIn(CONTEXTOS_ARCHIVO)
  contexto?: ContextoArchivo;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(60)
  entidadTipo?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  entidadId?: string;

  @ApiPropertyOptional({ default: 50, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limite?: number;
}
