import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { PaginacionQueryDto } from '../../../common/pagination/paginacion-query.dto';
import { TipoContenido, TIPOS_CONTENIDO } from '../entities/contenido.entity';

function booleanoDeQuery({ value }: { value: unknown }): unknown {
  if (value === 'true') return true;
  if (value === 'false') return false;
  return value;
}

export class ListarContenidosQueryDto extends PaginacionQueryDto {
  @ApiPropertyOptional({ enum: TIPOS_CONTENIDO })
  @IsOptional()
  @IsIn(TIPOS_CONTENIDO)
  tipo?: TipoContenido;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(booleanoDeQuery)
  @IsBoolean()
  publicado?: boolean;

  @ApiPropertyOptional({
    description: 'Solo presidencia, secretaria o administrador_institucion',
  })
  @IsOptional()
  @Transform(booleanoDeQuery)
  @IsBoolean()
  incluirEliminados?: boolean;
}

export class ListarContenidosPublicosQueryDto extends PaginacionQueryDto {
  @ApiPropertyOptional({ enum: TIPOS_CONTENIDO })
  @IsOptional()
  @IsIn(TIPOS_CONTENIDO)
  tipo?: TipoContenido;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(booleanoDeQuery)
  @IsBoolean()
  abiertoOtrasProvincias?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @Transform(booleanoDeQuery)
  @IsBoolean()
  vigentes?: boolean = true;
}

export class EliminarContenidoQueryDto {
  @ApiPropertyOptional({ maxLength: 300 })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  motivo?: string;
}
