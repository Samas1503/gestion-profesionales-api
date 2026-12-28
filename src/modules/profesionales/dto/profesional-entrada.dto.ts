import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsObject,
  IsOptional,
  IsString,
  IsISO8601,
  Length,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { Transform } from 'class-transformer';
import { DatosPersonalesCambiosDto } from './datos-personales.dto';

const ESTADOS = ['habilitado', 'no_habilitado', 'pendiente'] as const;

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

class CamposLegajoDto {
  @ApiPropertyOptional({ minLength: 2, maxLength: 200, example: 'Ana Ejemplo' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Length(2, 200)
  nombreCompleto?: string;

  @ApiPropertyOptional({ nullable: true, minLength: 1, maxLength: 100, example: 'Ana' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Length(1, 100)
  nombre?: string | null;

  @ApiPropertyOptional({ nullable: true, minLength: 1, maxLength: 100, example: 'Ejemplo' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Length(1, 100)
  apellido?: string | null;

  @ApiPropertyOptional({ nullable: true, format: 'date', example: '2024-01-15' })
  @IsOptional()
  @IsISO8601({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  fechaAltaMatricula?: string | null;

  @ApiPropertyOptional({ nullable: true, example: 'https://ejemplo.invalid/foto.jpg' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  fotoUrl?: string | null;

  @ApiPropertyOptional({ nullable: true, maxLength: 300 })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  lugarAtencion?: string | null;

  @ApiPropertyOptional({
    nullable: true,
    minLength: 2,
    maxLength: 120,
    description:
      'Localidad de atención declarada para exposición pública (ADR 0032). Dato estructurado; nunca se deriva de lugarAtencion.',
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Length(2, 120)
  localidad?: string | null;

  @ApiPropertyOptional({
    type: 'object',
    additionalProperties: {
      nullable: true,
      oneOf: [{ type: 'string' }, { type: 'number' }, { type: 'boolean' }],
    },
    description: 'Objeto plano de hasta 50 claves y 16 kB; las claves con prefijo _ son reservadas',
  })
  @IsOptional()
  @IsObject()
  datos?: Record<string, unknown>;

  @ApiPropertyOptional({ type: DatosPersonalesCambiosDto })
  @IsOptional()
  @Type(() => DatosPersonalesCambiosDto)
  @ValidateNested()
  datosPersonales?: DatosPersonalesCambiosDto;
}

export class ProfesionalAltaDto extends CamposLegajoDto {
  @ApiProperty({
    minLength: 1,
    maxLength: 30,
    pattern: '^[A-Za-z0-9./-]+$',
    example: 'MP-0001',
  })
  @Transform(trim)
  @IsString()
  @Length(1, 30)
  @Matches(/^[A-Za-z0-9./-]+$/)
  matricula!: string;

  @ApiPropertyOptional({ enum: ESTADOS, default: 'pendiente' })
  @IsOptional()
  @IsIn(ESTADOS)
  estadoHabilitacion?: (typeof ESTADOS)[number];
}

export class ProfesionalCambiosDto extends CamposLegajoDto {
  @ApiPropertyOptional({
    minLength: 1,
    maxLength: 30,
    pattern: '^[A-Za-z0-9./-]+$',
    example: 'MP-0001',
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Length(1, 30)
  @Matches(/^[A-Za-z0-9./-]+$/)
  matricula?: string;

  @ApiPropertyOptional({ enum: ESTADOS })
  @IsOptional()
  @IsIn(ESTADOS)
  estadoHabilitacion?: (typeof ESTADOS)[number];
}
