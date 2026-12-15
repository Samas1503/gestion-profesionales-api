import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';

/** Cuerpo de `POST /v1/auth/cambiar-contrasena`. */
export class CambiarContrasenaDto {
  @ApiProperty({ description: 'Contraseña actual' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  contrasenaActual!: string;

  @ApiProperty({
    description:
      'Contraseña nueva: mínimo 8 caracteres con letra, número y un especial de ! @ # $ % & * ? - _; distinta del DNI',
    minLength: 8,
  })
  @IsString()
  @IsNotEmpty()
  @MinLength(8)
  @MaxLength(200)
  contrasenaNueva!: string;
}
