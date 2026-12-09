import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsISO8601,
  IsInt,
  IsOptional,
  IsUUID,
  registerDecorator,
  ValidationOptions,
} from 'class-validator';
import { EstadoDocumento, ESTADOS_DOCUMENTO } from '../entities/documento.entity';

export const ANIO_MINIMO = 2000;

/** Año entre 2000 y el año actual más uno (etapa 1 §8). */
export function EsAnioDocumento(opciones?: ValidationOptions) {
  return function (objeto: object, propiedad: string) {
    registerDecorator({
      name: 'esAnioDocumento',
      target: objeto.constructor,
      propertyName: propiedad,
      options: opciones,
      validator: {
        validate(valor: unknown) {
          if (valor === undefined || valor === null) return true;
          if (typeof valor !== 'number' || !Number.isInteger(valor)) return false;
          return valor >= ANIO_MINIMO && valor <= new Date().getFullYear() + 1;
        },
        defaultMessage() {
          return `anio debe estar entre ${ANIO_MINIMO} y el año próximo inclusive`;
        },
      },
    });
  };
}

/** DocumentoAlta (etapa 1 §7). */
export class DocumentoAltaDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  profesionalId!: string;

  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  tipoDocumentoId!: string;

  @ApiProperty({ enum: ESTADOS_DOCUMENTO })
  @IsIn(ESTADOS_DOCUMENTO)
  estado!: EstadoDocumento;

  @ApiPropertyOptional({ description: `Entre ${ANIO_MINIMO} y el año actual más 1` })
  @IsOptional()
  @IsInt()
  @EsAnioDocumento()
  anio?: number;

  @ApiPropertyOptional({
    format: 'date-time',
    description: 'Requerido si estado es presentado; por defecto el momento actual',
  })
  @IsOptional()
  @IsISO8601()
  presentadoEn?: string;
}

/** DocumentoCambios: estado, anio y presentadoEn opcionales, al menos uno presente. */
export class DocumentoCambiosDto {
  @ApiPropertyOptional({ enum: ESTADOS_DOCUMENTO })
  @IsOptional()
  @IsIn(ESTADOS_DOCUMENTO)
  estado?: EstadoDocumento;

  @ApiPropertyOptional({ description: `Entre ${ANIO_MINIMO} y el año actual más 1` })
  @IsOptional()
  @IsInt()
  @EsAnioDocumento()
  anio?: number;

  @ApiPropertyOptional({ format: 'date-time' })
  @IsOptional()
  @IsISO8601()
  presentadoEn?: string;
}

export class TipoDocumentoRefDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  codigo!: string;

  @ApiProperty()
  nombre!: string;
}

export class DocumentoDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  profesionalId!: string;

  @ApiProperty({ type: TipoDocumentoRefDto })
  tipoDocumento!: TipoDocumentoRefDto;

  @ApiProperty({ enum: ESTADOS_DOCUMENTO })
  estado!: EstadoDocumento;

  @ApiProperty({ nullable: true })
  anio!: number | null;

  @ApiProperty({ nullable: true, format: 'date-time' })
  presentadoEn!: string | null;
}

export class PaginaDocumentosDto {
  @ApiProperty({ type: [DocumentoDto] })
  datos!: DocumentoDto[];

  @ApiProperty({ nullable: true })
  siguienteCursor!: string | null;
}

export class ProfesionalFaltanteRefDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  nombreCompleto!: string;

  @ApiProperty()
  matricula!: string;
}

export class FaltanteProfesionalDto {
  @ApiProperty({ type: ProfesionalFaltanteRefDto })
  profesional!: ProfesionalFaltanteRefDto;

  @ApiProperty({ type: [TipoDocumentoRefDto] })
  tiposFaltantes!: TipoDocumentoRefDto[];
}

export class PaginaFaltantesDto {
  @ApiProperty({ type: [FaltanteProfesionalDto] })
  datos!: FaltanteProfesionalDto[];

  @ApiProperty({ nullable: true })
  siguienteCursor!: string | null;
}
