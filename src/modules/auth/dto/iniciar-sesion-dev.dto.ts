import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

/** Cuerpo de `POST /v1/auth/dev/sesion`: la clave de un usuario de `USUARIOS_DEV`. */
export class IniciarSesionDevDto {
  @ApiProperty({ description: 'Clave del usuario ficticio de desarrollo', example: 'secretaria' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  usuario!: string;
}
