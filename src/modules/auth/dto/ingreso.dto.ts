import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

/** Cuerpo de `POST /v1/auth/ingreso`: identificador (username, DNI o correo) y contraseña. */
export class IngresoDto {
  @ApiProperty({
    description: 'Username, DNI (con o sin puntos) o correo. El servidor detecta el tipo.',
    example: 'jejemplo',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(254)
  identificador!: string;

  @ApiProperty({ description: 'Contraseña', example: 'contrasena-ejemplo-1!' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  contrasena!: string;
}
