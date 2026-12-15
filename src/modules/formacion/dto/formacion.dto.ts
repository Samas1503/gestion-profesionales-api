import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsISO8601,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { TipoFormacion, TIPOS_FORMACION } from '../entities/formacion.entity';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const FECHA_ISO = /^\d{4}-\d{2}-\d{2}$/;

/** En el alta los campos opcionales pueden omitirse, pero no valen null explícito. */
const siNoEsUndefined = (_objeto: unknown, valor: unknown) => valor !== undefined;

/** En la edición null borra los opcionales; por eso se valida solo el valor no nulo. */
const siNoEsUndefinedNiNull = (_objeto: unknown, valor: unknown) =>
  valor !== undefined && valor !== null;

export class FormacionAltaDto {
  @ApiProperty({ enum: TIPOS_FORMACION, example: 'curso' })
  @IsIn(TIPOS_FORMACION)
  tipo!: TipoFormacion;

  @ApiProperty({ minLength: 2, maxLength: 200, example: 'Curso de ejemplo' })
  @Transform(trim)
  @IsString()
  @Length(2, 200)
  titulo!: string;

  @ApiProperty({ minLength: 2, maxLength: 200, example: 'Instituto Ejemplo' })
  @Transform(trim)
  @IsString()
  @Length(2, 200)
  institucion!: string;

  @ApiPropertyOptional({ format: 'date', example: '2024-05-20' })
  @ValidateIf(siNoEsUndefined)
  @IsISO8601({ strict: true })
  @Matches(FECHA_ISO)
  fecha?: string;

  @ApiPropertyOptional({ minimum: 1950, example: 2024 })
  @ValidateIf(siNoEsUndefined)
  @IsInt()
  @Min(1950)
  @Max(2100)
  anio?: number;

  @ApiPropertyOptional({ minimum: 1, maximum: 10000, description: 'Solo si tipo es curso' })
  @ValidateIf(siNoEsUndefined)
  @IsInt()
  @Min(1)
  @Max(10000)
  horas?: number;

  @ApiPropertyOptional({ maxLength: 1000 })
  @ValidateIf(siNoEsUndefined)
  @IsString()
  @MaxLength(1000)
  detalle?: string;

  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Documento de respaldo del mismo profesional',
  })
  @ValidateIf(siNoEsUndefined)
  @IsUUID()
  documentoId?: string;
}

export class FormacionCambiosDto {
  @ApiPropertyOptional({ enum: TIPOS_FORMACION })
  @ValidateIf(siNoEsUndefined)
  @IsIn(TIPOS_FORMACION)
  tipo?: TipoFormacion;

  @ApiPropertyOptional({ minLength: 2, maxLength: 200 })
  @ValidateIf(siNoEsUndefined)
  @Transform(trim)
  @IsString()
  @Length(2, 200)
  titulo?: string;

  @ApiPropertyOptional({ minLength: 2, maxLength: 200 })
  @ValidateIf(siNoEsUndefined)
  @Transform(trim)
  @IsString()
  @Length(2, 200)
  institucion?: string;

  @ApiPropertyOptional({ nullable: true, format: 'date' })
  @ValidateIf(siNoEsUndefinedNiNull)
  @IsISO8601({ strict: true })
  @Matches(FECHA_ISO)
  fecha?: string | null;

  @ApiPropertyOptional({ nullable: true, minimum: 1950 })
  @ValidateIf(siNoEsUndefinedNiNull)
  @IsInt()
  @Min(1950)
  @Max(2100)
  anio?: number | null;

  @ApiPropertyOptional({ nullable: true, minimum: 1, maximum: 10000 })
  @ValidateIf(siNoEsUndefinedNiNull)
  @IsInt()
  @Min(1)
  @Max(10000)
  horas?: number | null;

  @ApiPropertyOptional({ nullable: true, maxLength: 1000 })
  @ValidateIf(siNoEsUndefinedNiNull)
  @IsString()
  @MaxLength(1000)
  detalle?: string | null;

  @ApiPropertyOptional({ nullable: true, format: 'uuid' })
  @ValidateIf(siNoEsUndefinedNiNull)
  @IsUUID()
  documentoId?: string | null;
}

export class FormacionDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ enum: TIPOS_FORMACION })
  tipo!: TipoFormacion;

  @ApiProperty()
  titulo!: string;

  @ApiProperty()
  institucion!: string;

  @ApiProperty({ nullable: true, format: 'date' })
  fecha!: string | null;

  @ApiProperty({ nullable: true })
  anio!: number | null;

  @ApiProperty({ nullable: true, description: 'Solo en cursos' })
  horas!: number | null;

  @ApiProperty({ nullable: true })
  detalle!: string | null;

  @ApiProperty({ nullable: true, format: 'uuid' })
  documentoId!: string | null;

  @ApiProperty({
    description:
      'Hay documento de respaldo y está presentado. No implica verificación con la institución emisora.',
  })
  tieneRespaldo!: boolean;

  @ApiProperty({ enum: ['pendiente', 'validada'] })
  estadoValidacion!: 'pendiente' | 'validada';

  @ApiProperty({ nullable: true, format: 'date-time' })
  validadaEn!: string | null;
}

export class RevocarValidacionFormacionDto {
  @ApiProperty({ minLength: 2, maxLength: 500 })
  @IsString()
  @Length(2, 500)
  motivo!: string;
}

export class EliminarFormacionQueryDto {
  @ApiPropertyOptional({ maxLength: 300 })
  @ValidateIf(siNoEsUndefined)
  @IsString()
  @MaxLength(300)
  motivo?: string;
}
