import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { CONTEXTOS_ARCHIVO, ContextoArchivo } from '../entities/archivo.entity';

export class SubirArchivoDto {
  @ApiProperty({ enum: CONTEXTOS_ARCHIVO, example: 'profesionales/foto' })
  @IsIn(CONTEXTOS_ARCHIVO)
  contexto!: ContextoArchivo;

  @ApiPropertyOptional({ example: 'profesional' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  entidadTipo?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  entidadId?: string;
}

export class ArchivoDto {
  @ApiProperty() id!: string;
  @ApiProperty({ enum: CONTEXTOS_ARCHIVO }) contexto!: ContextoArchivo;
  @ApiProperty({ nullable: true }) entidadTipo!: string | null;
  @ApiProperty({ nullable: true }) entidadId!: string | null;
  @ApiProperty() nombreOriginal!: string;
  @ApiProperty() mimeType!: string;
  @ApiProperty() extension!: string;
  @ApiProperty() tamanoBytes!: number;
  @ApiProperty() sha256!: string;
  @ApiProperty() urlContenido!: string;
  @ApiProperty() creadoEn!: string;
  @ApiProperty() actualizadoEn!: string;
}

export class ListaArchivosDto {
  @ApiProperty({ type: [ArchivoDto] }) datos!: ArchivoDto[];
}
