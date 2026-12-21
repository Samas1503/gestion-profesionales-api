import { ApiProperty } from '@nestjs/swagger';

/** Respuesta de `POST /v1/auth/ingreso`. */
export class SesionIngresoDto {
  @ApiProperty({ description: 'Token para el header Authorization' })
  accessToken!: string;

  @ApiProperty({
    description: 'Vencimiento del token en ISO 8601',
    example: '2026-12-14T20:00:00.000Z',
  })
  expiraEn!: string;

  @ApiProperty({
    description:
      'true si la pantalla de primer ingreso (mantener o cambiar la contraseña inicial) todavía no se resolvió',
  })
  debeOfrecerCambio!: boolean;
}
