import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsIn,
  IsISO8601,
  IsOptional,
  IsString,
  Length,
  MaxLength,
  registerDecorator,
  ValidationOptions,
} from 'class-validator';
import { TipoContenido, TIPOS_CONTENIDO } from '../entities/contenido.entity';

/** RN-3.5: el cuerpo es Markdown sin HTML crudo peligroso, sin distinguir mayúsculas. */
const PELIGROSO = /<script|<iframe|javascript:/i;

export function EsMarkdownSeguro(opciones?: ValidationOptions) {
  return function (objeto: object, propiedad: string) {
    registerDecorator({
      name: 'esMarkdownSeguro',
      target: objeto.constructor,
      propertyName: propiedad,
      options: opciones,
      validator: {
        validate(valor: unknown) {
          if (valor === undefined || valor === null) return true;
          return typeof valor === 'string' && !PELIGROSO.test(valor);
        },
        defaultMessage() {
          return 'El cuerpo no puede incluir HTML crudo peligroso';
        },
      },
    });
  };
}

export class ContenidoAltaDto {
  @ApiProperty({ enum: TIPOS_CONTENIDO })
  @IsIn(TIPOS_CONTENIDO)
  tipo!: TipoContenido;

  @ApiProperty({ minLength: 2, maxLength: 200 })
  @IsString()
  @Length(2, 200)
  titulo!: string;

  @ApiPropertyOptional({ description: 'Markdown sin HTML crudo, máximo 20.000 caracteres' })
  @IsOptional()
  @IsString()
  @MaxLength(20000)
  @EsMarkdownSeguro()
  cuerpo?: string;

  @ApiPropertyOptional({ format: 'date-time' })
  @IsOptional()
  @IsISO8601()
  inicio?: string;

  @ApiPropertyOptional({ format: 'date-time' })
  @IsOptional()
  @IsISO8601()
  fin?: string;

  @ApiPropertyOptional({ default: false, description: 'Solo puede ser true en curso o evento' })
  @IsOptional()
  @IsBoolean()
  abiertoOtrasProvincias?: boolean;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  publicado?: boolean;
}

export class ContenidoCambiosDto {
  @ApiPropertyOptional({ enum: TIPOS_CONTENIDO })
  @IsOptional()
  @IsIn(TIPOS_CONTENIDO)
  tipo?: TipoContenido;

  @ApiPropertyOptional({ minLength: 2, maxLength: 200 })
  @IsOptional()
  @IsString()
  @Length(2, 200)
  titulo?: string;

  @ApiPropertyOptional({ description: 'Markdown sin HTML crudo, máximo 20.000 caracteres' })
  @IsOptional()
  @IsString()
  @MaxLength(20000)
  @EsMarkdownSeguro()
  cuerpo?: string;

  @ApiPropertyOptional({ format: 'date-time' })
  @IsOptional()
  @IsISO8601()
  inicio?: string;

  @ApiPropertyOptional({ format: 'date-time' })
  @IsOptional()
  @IsISO8601()
  fin?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  abiertoOtrasProvincias?: boolean;

  @ApiPropertyOptional({ description: 'Publicar o despublicar es un PATCH con este campo' })
  @IsOptional()
  @IsBoolean()
  publicado?: boolean;
}

export class ContenidoPublicoDto {
  @ApiProperty()
  id!: string;

  @ApiProperty({ enum: TIPOS_CONTENIDO })
  tipo!: TipoContenido;

  @ApiProperty()
  titulo!: string;

  @ApiProperty({ nullable: true })
  cuerpo!: string | null;

  @ApiProperty({ nullable: true, format: 'date-time' })
  inicio!: string | null;

  @ApiProperty({ nullable: true, format: 'date-time' })
  fin!: string | null;

  @ApiProperty()
  abiertoOtrasProvincias!: boolean;
}

export class ContenidoDto extends ContenidoPublicoDto {
  @ApiProperty()
  publicado!: boolean;

  @ApiProperty({ format: 'date-time' })
  creadoEn!: string;

  @ApiProperty({ format: 'date-time' })
  actualizadoEn!: string;
}

export class PaginaContenidosDto {
  @ApiProperty({ type: [ContenidoDto] })
  datos!: ContenidoDto[];

  @ApiProperty({ nullable: true })
  siguienteCursor!: string | null;
}

export class PaginaContenidosPublicosDto {
  @ApiProperty({ type: [ContenidoPublicoDto] })
  datos!: ContenidoPublicoDto[];

  @ApiProperty({ nullable: true })
  siguienteCursor!: string | null;
}
