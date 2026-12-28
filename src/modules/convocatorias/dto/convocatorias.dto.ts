import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsEmail,
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { PaginacionQueryDto } from '../../../common/pagination/paginacion-query.dto';
import {
  DESTINATARIOS_CONVOCATORIA,
  DestinatarioConvocatoria,
  EstadoInscripcion,
  TipoInscripto,
  TIPOS_INSCRIPTO,
} from '../entities/convocatorias.entity';

const COSTO_DECIMAL = /^\d{1,10}(\.\d{1,2})?$/;

export class ConvocatoriaUpsertDto {
  @ApiProperty({ format: 'date-time' })
  @IsISO8601()
  apertura!: string;

  @ApiProperty({ format: 'date-time' })
  @IsISO8601()
  cierre!: string;

  @ApiPropertyOptional({
    nullable: true,
    description: 'Cupo máximo; null o ausencia significa sin cupo',
  })
  @ValidateIf((_, valor) => valor !== undefined && valor !== null)
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100000)
  cupo?: number | null;

  @ApiProperty({ type: [String], enum: DESTINATARIOS_CONVOCATORIA })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayUnique()
  @ArrayMaxSize(3)
  @IsIn(DESTINATARIOS_CONVOCATORIA, { each: true })
  destinatarios!: DestinatarioConvocatoria[];

  @ApiPropertyOptional({
    nullable: true,
    description: 'Costo como decimal de texto; null significa convocatoria gratuita',
  })
  @ValidateIf((_, valor) => valor !== undefined && valor !== null)
  @IsString()
  @Matches(COSTO_DECIMAL)
  costo?: string | null;
}

export class DisertanteAltaDto {
  @ApiPropertyOptional({
    nullable: true,
    description: 'Legajo vinculado; null o ausencia = externo',
  })
  @ValidateIf((_, valor) => valor !== undefined && valor !== null)
  @IsUUID()
  profesionalId?: string | null;

  @ApiProperty({ minLength: 2, maxLength: 200 })
  @IsString()
  @Length(2, 200)
  nombreCompleto!: string;

  @ApiPropertyOptional({ nullable: true, maxLength: 200 })
  @ValidateIf((_, valor) => valor !== undefined && valor !== null)
  @IsString()
  @MaxLength(200)
  tituloProfesional?: string | null;

  @ApiPropertyOptional({ nullable: true, maxLength: 2000 })
  @ValidateIf((_, valor) => valor !== undefined && valor !== null)
  @IsString()
  @MaxLength(2000)
  presentacion?: string | null;
}

export class DisertanteCambiosDto {
  @ApiPropertyOptional({ nullable: true })
  @ValidateIf((_, valor) => valor !== undefined && valor !== null)
  @IsUUID()
  profesionalId?: string | null;

  @ApiPropertyOptional({ minLength: 2, maxLength: 200 })
  @IsOptional()
  @IsString()
  @Length(2, 200)
  nombreCompleto?: string;

  @ApiPropertyOptional({ nullable: true, maxLength: 200 })
  @ValidateIf((_, valor) => valor !== undefined && valor !== null)
  @IsString()
  @MaxLength(200)
  tituloProfesional?: string | null;

  @ApiPropertyOptional({ nullable: true, maxLength: 2000 })
  @ValidateIf((_, valor) => valor !== undefined && valor !== null)
  @IsString()
  @MaxLength(2000)
  presentacion?: string | null;
}

export class AsignarDisertantesDto {
  @ApiProperty({
    type: [String],
    description: 'Ids ordenados de disertantes; una lista vacía quita todas las asignaciones',
  })
  @IsArray()
  @ArrayMaxSize(50)
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  disertantes!: string[];
}

export class InscripcionManualDto {
  @ApiProperty({ enum: TIPOS_INSCRIPTO })
  @IsIn(TIPOS_INSCRIPTO)
  tipoInscripto!: TipoInscripto;

  @ApiPropertyOptional({ description: 'Requerido solo cuando tipoInscripto es matriculado' })
  @IsOptional()
  @IsUUID()
  profesionalId?: string;

  @ApiPropertyOptional({ minLength: 2, maxLength: 200 })
  @IsOptional()
  @IsString()
  @Length(2, 200)
  nombreCompleto?: string;

  @ApiPropertyOptional({ format: 'email', maxLength: 254 })
  @IsOptional()
  @IsEmail()
  @MaxLength(254)
  email?: string;

  @ApiPropertyOptional({ maxLength: 30 })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  telefono?: string;
}

export class InscripcionCambiosDto {
  @ApiProperty({ enum: ['confirmada', 'cancelada'] })
  @IsIn(['confirmada', 'cancelada'])
  estado!: 'confirmada' | 'cancelada';

  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  motivoCancelacion?: string;
}

export class CobroInscripcionDto {
  @ApiProperty({ minLength: 2, maxLength: 80 })
  @IsString()
  @Length(2, 80)
  medioPago!: string;
}

export class ListarInscripcionesQueryDto extends PaginacionQueryDto {
  @ApiPropertyOptional({ enum: ['registrada', 'confirmada', 'cancelada'] })
  @IsOptional()
  @IsIn(['registrada', 'confirmada', 'cancelada'])
  estado?: EstadoInscripcion;
}

export class EliminarDisertanteQueryDto {
  @ApiPropertyOptional({ maxLength: 300 })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  motivo?: string;
}

/* DTOs de respuesta: el mapper decide qué campos salen del servicio. */

export class DisertanteDto {
  @ApiProperty() id!: string;
  @ApiProperty({ nullable: true }) profesionalId!: string | null;
  @ApiProperty() nombreCompleto!: string;
  @ApiProperty({ nullable: true }) tituloProfesional!: string | null;
  @ApiProperty({ nullable: true }) presentacion!: string | null;
  @ApiProperty() esExterno!: boolean;
  @ApiProperty({ format: 'date-time' }) creadoEn!: string;
  @ApiProperty({ format: 'date-time' }) actualizadoEn!: string;
}

export class DisertanteAsignadoDto extends DisertanteDto {
  @ApiProperty() orden!: number;
}

export class PaginaDisertantesDto {
  @ApiProperty({ type: [DisertanteDto] }) datos!: DisertanteDto[];
  @ApiProperty({ nullable: true }) siguienteCursor!: string | null;
}

export class ConvocatoriaDto {
  @ApiProperty() id!: string;
  @ApiProperty() contenidoId!: string;
  @ApiProperty({ format: 'date-time' }) apertura!: string;
  @ApiProperty({ format: 'date-time' }) cierre!: string;
  @ApiProperty({ nullable: true }) cupo!: number | null;
  @ApiProperty({ type: [String], enum: DESTINATARIOS_CONVOCATORIA })
  destinatarios!: DestinatarioConvocatoria[];
  @ApiProperty({ nullable: true, description: 'Decimal serializado como texto' })
  costo!: string | null;
  @ApiProperty({ format: 'date-time' }) creadoEn!: string;
  @ApiProperty({ format: 'date-time' }) actualizadoEn!: string;
}

export class ComprobanteInternoDto {
  @ApiProperty() id!: string;
  @ApiProperty() inscripcionId!: string;
  @ApiProperty() movimientoId!: string;
  @ApiProperty({ description: 'Número entero serializado como texto por precisión JSON' })
  numero!: string;
  @ApiProperty({ format: 'date-time' }) emitidoEn!: string;
  @ApiProperty() nombreInscripto!: string;
  @ApiProperty() cursoTitulo!: string;
  @ApiProperty({ description: 'Decimal serializado como texto' }) monto!: string;
  @ApiProperty() medioPago!: string;
  @ApiProperty({ example: 'interno_no_fiscal' }) tipo!: string;
}

export class InscripcionDto {
  @ApiProperty() id!: string;
  @ApiProperty() convocatoriaId!: string;
  @ApiProperty() contenidoId!: string;
  @ApiProperty() cursoTitulo!: string;
  @ApiProperty({ enum: TIPOS_INSCRIPTO }) tipoInscripto!: TipoInscripto;
  @ApiProperty({ nullable: true }) profesionalId!: string | null;
  @ApiProperty() nombreCompleto!: string;
  @ApiProperty({ nullable: true }) email!: string | null;
  @ApiProperty({ nullable: true }) telefono!: string | null;
  @ApiProperty({ enum: ['registrada', 'confirmada', 'cancelada'] }) estado!: EstadoInscripcion;
  @ApiProperty({ enum: ['no_requerido', 'pendiente', 'registrado'] })
  estadoCobro!: 'no_requerido' | 'pendiente' | 'registrado';
  @ApiProperty({ nullable: true }) movimientoId!: string | null;
  @ApiProperty({ format: 'date-time' }) registradaEn!: string;
  @ApiProperty({ nullable: true, format: 'date-time' }) canceladaEn!: string | null;
  @ApiProperty({ nullable: true }) motivoCancelacion!: string | null;
  @ApiProperty({ nullable: true }) costo!: string | null;
  @ApiProperty({ type: ComprobanteInternoDto, nullable: true })
  comprobante!: ComprobanteInternoDto | null;
}

export class PaginaInscripcionesDto {
  @ApiProperty({ type: [InscripcionDto] }) datos!: InscripcionDto[];
  @ApiProperty({ nullable: true }) siguienteCursor!: string | null;
}

export class ResumenInscripcionesDto {
  @ApiProperty() convocatoriaId!: string;
  @ApiProperty({ nullable: true }) cupo!: number | null;
  @ApiProperty() ocupadas!: number;
  @ApiProperty({ nullable: true }) disponibles!: number | null;
  @ApiProperty() registradas!: number;
  @ApiProperty() confirmadas!: number;
  @ApiProperty() canceladas!: number;
}
