import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsIn, IsOptional, IsString, Length } from 'class-validator';
import { PaginacionQueryDto } from '../../../common/pagination/paginacion-query.dto';
import { EstadoSugerencia, TipoSugerencia } from '../entities/sugerencia.entity';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class SugerenciaAltaDto {
  @ApiProperty({ enum: ['queja', 'sugerencia'] })
  @IsIn(['queja', 'sugerencia'])
  tipo!: TipoSugerencia;

  @ApiProperty({ minLength: 10, maxLength: 5000 })
  @Transform(trim)
  @IsString()
  @Length(10, 5000)
  texto!: string;
}

export class SugerenciaAutorDto {
  @ApiProperty({ format: 'uuid' }) profesionalId!: string;
  @ApiProperty() nombreCompleto!: string;
}

export class SugerenciaDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ enum: ['queja', 'sugerencia'] }) tipo!: TipoSugerencia;
  @ApiProperty({ enum: ['nueva', 'en_revision', 'respondida', 'cerrada'] })
  estado!: EstadoSugerencia;
  @ApiProperty({ description: 'Extracto truncado a 200 caracteres' }) extracto!: string;
  @ApiPropertyOptional({ description: 'Texto completo; solo detalle y respuesta de creación' })
  texto?: string;
  @ApiPropertyOptional({ type: SugerenciaAutorDto })
  autor?: SugerenciaAutorDto;
  @ApiProperty({ nullable: true }) respuesta!: string | null;
  @ApiProperty({ nullable: true, format: 'date-time' }) respondidaEn!: string | null;
  @ApiProperty({ nullable: true, format: 'date-time' }) cerradaEn!: string | null;
  @ApiProperty({ format: 'date-time' }) creadoEn!: string;
}

export class PaginaSugerenciasDto {
  @ApiProperty({ type: [SugerenciaDto] }) datos!: SugerenciaDto[];
  @ApiProperty({ nullable: true }) siguienteCursor!: string | null;
}

export class ListSugerenciasQueryDto extends PaginacionQueryDto {
  @ApiPropertyOptional({ enum: ['nueva', 'en_revision', 'respondida', 'cerrada'] })
  @IsOptional()
  @IsIn(['nueva', 'en_revision', 'respondida', 'cerrada'])
  estado?: EstadoSugerencia;

  @ApiPropertyOptional({ enum: ['queja', 'sugerencia'] })
  @IsOptional()
  @IsIn(['queja', 'sugerencia'])
  tipo?: TipoSugerencia;

  @ApiPropertyOptional({ type: Boolean })
  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  incluirEliminados?: boolean;
}

export class SugerenciaGestionDto {
  @ApiPropertyOptional({ enum: ['nueva', 'en_revision', 'respondida', 'cerrada'] })
  @IsOptional()
  @IsIn(['nueva', 'en_revision', 'respondida', 'cerrada'])
  estado?: EstadoSugerencia;

  @ApiPropertyOptional({ minLength: 10, maxLength: 5000 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Length(10, 5000)
  respuesta?: string;
}

export class EliminarSugerenciaQueryDto {
  @ApiPropertyOptional({ minLength: 2, maxLength: 300 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Length(2, 300)
  motivo?: string;
}
