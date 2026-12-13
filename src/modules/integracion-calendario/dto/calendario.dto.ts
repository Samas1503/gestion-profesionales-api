import { ApiProperty } from '@nestjs/swagger';

/**
 * DTO `ConexionCalendario` (anexo §11): nunca expone tokens, ciphertext,
 * `google_calendar_id` interno ni scopes concedidos.
 */
export class ConexionCalendarioDto {
  @ApiProperty({ enum: ['sin_conexion', 'conectada', 'requiere_reconexion'] })
  estado!: 'sin_conexion' | 'conectada' | 'requiere_reconexion';

  @ApiProperty({ nullable: true, type: String })
  cuentaEmail!: string | null;

  @ApiProperty({ nullable: true, type: String, format: 'date-time' })
  conectadaEn!: string | null;

  @ApiProperty({ nullable: true, type: String })
  ultimoErrorCodigo!: string | null;
}

/** DTO `InicioConexionCalendario` (anexo §11). El state viaja dentro de la URL. */
export class InicioConexionCalendarioDto {
  @ApiProperty({ format: 'uri' })
  urlAutorizacion!: string;

  @ApiProperty({ format: 'date-time' })
  expiraEn!: string;
}
