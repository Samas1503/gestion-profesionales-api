import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsOptional, IsString, Length } from 'class-validator';
import { PaginacionQueryDto } from '../../../common/pagination/paginacion-query.dto';

function booleanoDeQuery({ value }: { value: unknown }): unknown {
  if (value === 'true') return true;
  if (value === 'false') return false;
  return value;
}

/** Query del listado interno de credenciales: mismos criterios de paginación que profesionales. */
export class ListCredencialesQueryDto extends PaginacionQueryDto {
  @ApiPropertyOptional({
    minLength: 2,
    maxLength: 50,
    description:
      'Prefijo de nombre, apellido, nombre completo o matrícula, sin distinguir mayúsculas',
  })
  @IsOptional()
  @IsString()
  @Length(2, 50)
  q?: string;

  @ApiPropertyOptional({
    type: Boolean,
    description: 'true: solo con credencial vigente; false: solo sin credencial vigente',
  })
  @IsOptional()
  @Transform(booleanoDeQuery)
  @IsBoolean()
  conCredencial?: boolean;
}

/**
 * Ítem de la galería interna de credenciales. Nunca incluye DNI ni el token
 * como campo suelto: el token solo aparece como último segmento de
 * urlVerificacion cuando hay credencial vigente.
 *
 * Se llama ResumenListado porque `CredencialResumenDto` ya es el resumen
 * embebido del detalle de un legajo ({id, emitidaEn}) en profesionales.
 */
export class CredencialResumenListadoDto {
  @ApiProperty({ format: 'uuid' })
  profesionalId!: string;

  @ApiProperty({ example: 'Ana Ejemplo' })
  nombreCompleto!: string;

  @ApiProperty({ example: 'MP-0001' })
  matricula!: string;

  @ApiProperty({ type: String, nullable: true, example: null })
  fotoUrl!: string | null;

  @ApiProperty({ type: String, nullable: true, format: 'date-time' })
  emitidaEn!: string | null;

  @ApiProperty({
    type: String,
    nullable: true,
    example: 'http://localhost:3000/verificar/<token-opaco>',
  })
  urlVerificacion!: string | null;

  @ApiProperty({ enum: ['habilitado', 'no_habilitado', 'pendiente'] })
  estadoHabilitacion!: 'habilitado' | 'no_habilitado' | 'pendiente';
}

export class PaginaCredencialesDto {
  @ApiProperty({ type: [CredencialResumenListadoDto] })
  datos!: CredencialResumenListadoDto[];

  @ApiProperty({ nullable: true })
  siguienteCursor!: string | null;
}
