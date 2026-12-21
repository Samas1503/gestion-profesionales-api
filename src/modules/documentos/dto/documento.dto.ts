import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Length,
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

/** DocumentoAlta del personal: toda presentación entra en `presentado`. */
export class DocumentoAltaDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  profesionalId!: string;

  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  tipoDocumentoId!: string;

  @ApiPropertyOptional({ description: `Entre ${ANIO_MINIMO} y el año actual más 1` })
  @IsOptional()
  @IsInt()
  @EsAnioDocumento()
  anio?: number;

  @ApiPropertyOptional({ format: 'date-time', description: 'Por defecto el momento actual' })
  @IsOptional()
  @IsISO8601()
  presentadoEn?: string;

  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Archivo propio con contexto documentos/legajo',
  })
  @IsOptional()
  @IsUUID()
  archivoId?: string;
}

/** Correcciones administrativas de metadatos; nunca cambian el estado. */
export class DocumentoCambiosDto {
  @ApiPropertyOptional({ description: `Entre ${ANIO_MINIMO} y el año actual más 1` })
  @IsOptional()
  @IsInt()
  @EsAnioDocumento()
  anio?: number;

  @ApiPropertyOptional({ format: 'date-time' })
  @IsOptional()
  @IsISO8601()
  presentadoEn?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  archivoId?: string;
}

export class DocumentoPresentacionDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  tipoDocumentoId!: string;

  @ApiPropertyOptional({ description: `Entre ${ANIO_MINIMO} y el año actual más 1` })
  @IsOptional()
  @IsInt()
  @EsAnioDocumento()
  anio?: number;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  archivoId?: string;
}

export class DocumentoRePresentacionDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  archivoId!: string;
}

export class DocumentoObservacionDto {
  @ApiProperty({ minLength: 2, maxLength: 500 })
  @IsString()
  @Length(2, 500)
  motivo!: string;
}

export class DocumentoRechazoDto {
  @ApiProperty({ minLength: 2, maxLength: 500 })
  @IsString()
  @Length(2, 500)
  motivo!: string;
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

  @ApiProperty({ nullable: true, format: 'uuid' })
  archivoId!: string | null;

  @ApiProperty({ nullable: true })
  motivoRevision!: string | null;

  @ApiProperty({ nullable: true, format: 'date-time' })
  revisadoEn!: string | null;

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

export class TipoDocumentoFaltanteDto extends TipoDocumentoRefDto {
  @ApiProperty({ enum: ['sin_presentar', 'en_revision', 'observado', 'rechazado'] })
  situacion!: 'sin_presentar' | 'en_revision' | 'observado' | 'rechazado';
}

export class FaltanteProfesionalDto {
  @ApiProperty({ type: ProfesionalFaltanteRefDto })
  profesional!: ProfesionalFaltanteRefDto;

  @ApiProperty({ type: [TipoDocumentoFaltanteDto] })
  tiposFaltantes!: TipoDocumentoFaltanteDto[];
}

export class PaginaFaltantesDto {
  @ApiProperty({ type: [FaltanteProfesionalDto] })
  datos!: FaltanteProfesionalDto[];

  @ApiProperty({ nullable: true })
  siguienteCursor!: string | null;
}
