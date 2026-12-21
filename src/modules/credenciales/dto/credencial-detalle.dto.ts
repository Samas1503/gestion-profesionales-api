import { ApiProperty } from '@nestjs/swagger';

/**
 * Datos para imprimir la credencial (HU-1.13). Claves exactas; nunca incluye
 * DNI, vencimiento, estado de habilitación ni el token como campo suelto:
 * el token solo viaja como último segmento de `urlVerificacion` (RN-1.9).
 */
export class CredencialDetalleDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'Ana Ejemplo' })
  nombreCompleto!: string;

  @ApiProperty({ example: 'MP-0001' })
  matricula!: string;

  @ApiProperty({ format: 'date-time' })
  emitidaEn!: string;

  @ApiProperty({ example: 'http://localhost:3000/verificar/<token-opaco>' })
  urlVerificacion!: string;

  @ApiProperty({ type: String, nullable: true, example: null })
  fotoUrl!: string | null;
}
