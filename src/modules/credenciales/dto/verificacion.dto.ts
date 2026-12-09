import { ApiProperty } from '@nestjs/swagger';

/**
 * Respuesta pública de verificación del QR (RN-1.7): exactamente estas cuatro
 * claves, minimización de datos personales. Campos finales sujetos a PA-1.3.
 */
export class VerificacionDto {
  @ApiProperty({ example: 'Ana Ejemplo' })
  nombreCompleto!: string;

  @ApiProperty({ example: 'MP-0001' })
  matricula!: string;

  @ApiProperty({ example: true })
  habilitado!: boolean;

  @ApiProperty({ example: 'Colegio Demo' })
  tenantNombre!: string;
}
