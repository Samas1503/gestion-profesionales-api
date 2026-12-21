import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/** Ítem de la lectura de auditoría. No expone `detalle`: puede ser sensible. */
export class AuditoriaItemDto {
  @ApiProperty() id!: string;
  @ApiProperty({ description: 'ISO 8601 con offset' }) ocurridoEn!: string;
  @ApiProperty({ enum: ['solicitud', 'dominio'] }) origen!: string;
  @ApiProperty() accion!: string;
  @ApiProperty() recursoTipo!: string;
  @ApiPropertyOptional({ nullable: true }) recursoId!: string | null;
  @ApiPropertyOptional({ nullable: true }) actorUserId!: string | null;
  @ApiProperty({ type: [String] }) actorRoles!: string[];
  @ApiPropertyOptional({ nullable: true }) requestId!: string | null;
  @ApiPropertyOptional({ nullable: true }) metodo!: string | null;
  @ApiPropertyOptional({ nullable: true }) ruta!: string | null;
  @ApiPropertyOptional({ nullable: true }) status!: number | null;
  @ApiPropertyOptional({ nullable: true, enum: ['exito', 'denegado', 'fallido', 'error'] })
  resultado!: string | null;
  @ApiPropertyOptional({ nullable: true }) ip!: string | null;
  @ApiPropertyOptional({ nullable: true }) userAgent!: string | null;
  @ApiPropertyOptional({ nullable: true }) diff!: Record<string, unknown> | null;
}

export class PaginaAuditoriaDto {
  @ApiProperty({ type: [AuditoriaItemDto] }) datos!: AuditoriaItemDto[];
  @ApiPropertyOptional({ nullable: true }) siguienteCursor!: string | null;
}
