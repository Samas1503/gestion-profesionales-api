import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  MaxLength,
} from 'class-validator';

export class BuscarPacienteQueryDto {
  @ApiPropertyOptional({ example: 'DNI' })
  @IsOptional()
  @IsString()
  documentoTipo?: string;

  @ApiPropertyOptional({ example: '00000000' })
  @IsOptional()
  @IsString()
  documentoNumero?: string;
}

export class CrearPacienteDto {
  @ApiPropertyOptional({ example: 'DNI' })
  @IsOptional()
  @IsString()
  documentoTipo?: string;

  @ApiProperty({ example: '00000000' })
  @IsString()
  @Length(1, 30)
  documentoNumero!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  nombreCompleto?: string;

  @ApiPropertyOptional({ description: 'E.164' })
  @IsOptional()
  @IsString()
  telefono?: string;

  @ApiPropertyOptional({ format: 'date' })
  @IsOptional()
  @IsString()
  fechaNacimiento?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  ocupacion?: string;
}

export class ActualizarPacienteDto {
  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  nombreCompleto?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  telefono?: string | null;

  @ApiPropertyOptional({ nullable: true, format: 'date' })
  @IsOptional()
  @IsString()
  fechaNacimiento?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  ocupacion?: string | null;
}

export class PacienteClinicoDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  documentoTipo!: string;

  @ApiProperty()
  documentoNumero!: string;

  @ApiProperty({ nullable: true })
  nombreCompleto!: string | null;

  @ApiProperty({ nullable: true })
  telefono!: string | null;

  @ApiProperty({ nullable: true, format: 'date' })
  fechaNacimiento!: string | null;

  @ApiProperty({ nullable: true })
  ocupacion!: string | null;
}

export class CrearHistoriaDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  pacienteId!: string;
}

export class HistoriaDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  pacienteId!: string;

  @ApiProperty({ format: 'uuid' })
  profesionalId!: string;

  @ApiProperty()
  numeroHistoria!: number;

  @ApiProperty({ format: 'date-time' })
  creadoEn!: string;
}

export class FichaDto {
  @ApiProperty()
  @IsString()
  zona!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  detalle?: string;
}

export class CrearEntradaDto {
  @ApiProperty()
  @IsString()
  @Length(1, 10000)
  nota!: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  encuentroId?: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'corrección por referencia (RN-4.6)' })
  @IsOptional()
  @IsUUID()
  corrigeEntradaId?: string;

  @ApiPropertyOptional({ type: 'object', additionalProperties: true })
  @IsOptional()
  @IsObject()
  datos?: Record<string, unknown>;

  @ApiPropertyOptional({ type: [FichaDto] })
  @IsOptional()
  @IsArray()
  fichas?: FichaDto[];
}

export class CrearEncuentroDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  plantillaVersionId!: string;

  @ApiProperty({ enum: ['evaluacion_inicial', 'control', 'urgencia'] })
  @IsIn(['evaluacion_inicial', 'control', 'urgencia'])
  tipo!: string;

  @ApiProperty()
  @IsString()
  @Length(1, 2000)
  motivo!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  tiempoEvolucion?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  turnoId?: string;
}

export class GuardarRespuestasDto {
  @ApiProperty({ type: 'object', additionalProperties: true })
  @IsObject()
  respuestas!: Record<string, unknown>;
}

export class CrearEvolucionDto {
  @ApiProperty()
  @IsString()
  @Length(1, 10000)
  nota!: string;

  @ApiPropertyOptional({ type: [FichaDto] })
  @IsOptional()
  @IsArray()
  fichas?: FichaDto[];
}

export class IniciarAtencionDto {
  @ApiProperty({ minLength: 1, maxLength: 2000 })
  @IsString()
  @Length(1, 2000)
  motivo!: string;

  @ApiPropertyOptional({ maxLength: 200 })
  @IsOptional()
  @IsString()
  @Length(1, 200)
  tiempoEvolucion?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  plantillaVersionId?: string;
}

export class AltaAfeccionDto {
  @ApiProperty({ example: 'S94.1' })
  @IsString()
  codigo!: string;

  @ApiProperty({ example: 'OMS 2019 (ClaML en)', description: 'edición del catálogo CIE-10' })
  @IsString()
  versionCatalogo!: string;

  @ApiProperty({ example: 'PIE-ARCO' })
  @IsString()
  zona!: string;

  @ApiProperty({ enum: ['izquierdo', 'derecho'] })
  @IsIn(['izquierdo', 'derecho'])
  lateralidad!: string;

  @ApiPropertyOptional({ enum: ['leve', 'moderada', 'severa', 'no_especificada'] })
  @IsOptional()
  @IsIn(['leve', 'moderada', 'severa', 'no_especificada'])
  severidad?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  nota?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  entradaId?: string;

  @ApiProperty({ format: 'date' })
  @IsString()
  fechaAtencion!: string;
}

export class EventoAfeccionDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(1, 300)
  motivo?: string;

  @ApiPropertyOptional({ enum: ['leve', 'moderada', 'severa', 'no_especificada'] })
  @IsOptional()
  @IsIn(['leve', 'moderada', 'severa', 'no_especificada'])
  severidad?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  nota?: string;

  @ApiPropertyOptional({ format: 'date' })
  @IsOptional()
  @IsString()
  fechaAtencion?: string;
}

export class CrearConsentimientoDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  plantillaVersionId!: string;

  @ApiProperty({ type: [String] })
  @IsArray()
  procedimientos!: string[];

  @ApiProperty()
  @IsBoolean()
  autorizaFotos!: boolean;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  historiaId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  responsableId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  observaciones?: string;

  @ApiProperty({
    type: 'object',
    additionalProperties: true,
    description: 'firma embebida: { firmante, trazo | imagenRef }',
  })
  @IsObject()
  firma!: { firmante: 'paciente' | 'responsable'; trazo?: unknown; imagenRef?: string };
}

export class RevocarConsentimientoDto {
  @ApiProperty()
  @IsString()
  @Length(1, 300)
  motivo!: string;
}

export class CrearPlantillaDto {
  @ApiProperty({ example: 'podologia-jujuy' })
  @IsString()
  codigo!: string;

  @ApiProperty()
  @IsString()
  nombre!: string;

  @ApiProperty()
  @IsString()
  especialidad!: string;
}

export class ClonarVersionDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  copiarDeVersionId?: string;
}

export class ObligatoriedadDto {
  @ApiProperty()
  @IsString()
  campoCodigo!: string;

  @ApiProperty()
  @IsBoolean()
  obligatorio!: boolean;
}

export class CodigosQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  q?: string;

  @ApiPropertyOptional({ description: 'edición del catálogo' })
  @IsOptional()
  @IsString()
  edicion?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sistema?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  grupo?: string;
}

export class EventoAfeccionAltaDto {
  @ApiProperty({ enum: ['actualizar', 'resolver', 'anular'] })
  @IsIn(['actualizar', 'resolver', 'anular'])
  tipo!: 'actualizar' | 'resolver' | 'anular';

  @ApiPropertyOptional({ maxLength: 300 })
  @IsOptional()
  @IsString()
  @Length(1, 300)
  motivo?: string;

  @ApiPropertyOptional({ enum: ['leve', 'moderada', 'severa', 'no_especificada'] })
  @IsOptional()
  @IsString()
  severidad?: string;

  @ApiPropertyOptional({ maxLength: 1000 })
  @IsOptional()
  @IsString()
  @Length(1, 1000)
  nota?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  fechaAtencion?: string;
}

export class AfeccionesQueryDto {
  @ApiPropertyOptional({ enum: ['vigente', 'resuelta', 'anulada'] })
  @IsOptional()
  @IsString()
  estado?: string;

  @ApiPropertyOptional({ description: 'grupo clínico del catálogo (por ejemplo micotica)' })
  @IsOptional()
  @IsString()
  grupo?: string;

  @ApiPropertyOptional({ description: 'código CIE-10 exacto' })
  @IsOptional()
  @IsString()
  codigo?: string;

  @ApiPropertyOptional({ description: 'código de zona corporal' })
  @IsOptional()
  @IsString()
  zona?: string;

  @ApiPropertyOptional({ enum: ['izquierdo', 'derecho'] })
  @IsOptional()
  @IsString()
  lateralidad?: string;

  @ApiPropertyOptional({ description: 'delta: solo eventos con seq mayor al indicado' })
  @IsOptional()
  @IsString()
  desde?: string;
}

export class Mapa3dQueryDto {
  @ApiPropertyOptional({
    description: 'origen=afeccion|diagnostico, repetible o separada por comas (RN-4A.20)',
  })
  @IsOptional()
  @IsString()
  origen?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  encuentroId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  limite?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  cursor?: string;
}

export class ReemplazarDefinicionDto {
  @ApiProperty({ type: 'array', items: { type: 'object' } })
  @IsArray()
  secciones!: Record<string, unknown>[];

  @ApiPropertyOptional({ type: 'array', items: { type: 'object' } })
  @IsOptional()
  @IsArray()
  layouts?: { nombre: string; definicion: unknown }[];
}
