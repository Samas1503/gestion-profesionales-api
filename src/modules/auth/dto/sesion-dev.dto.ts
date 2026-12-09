import { ApiProperty } from '@nestjs/swagger';

/** Respuesta de `POST /v1/auth/dev/sesion` (D7). */
export class SesionDevDto {
  @ApiProperty({ description: 'Token HS256 de desarrollo para el header Authorization' })
  accessToken!: string;

  @ApiProperty({
    description: 'Vencimiento del token en ISO 8601',
    example: '2026-12-10T20:00:00.000Z',
  })
  expiraEn!: string;
}
