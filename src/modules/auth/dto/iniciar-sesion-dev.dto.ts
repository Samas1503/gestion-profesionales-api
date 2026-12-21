import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

/** Cuerpo de `POST /v1/auth/dev/sesion`: la clave de un usuario de `USUARIOS_DEV`. */
export class IniciarSesionDevDto {
  @ApiProperty({ description: 'Clave del usuario ficticio de desarrollo', example: 'secretaria' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  usuario!: string;

  @ApiPropertyOptional({
    description:
      'Clave compartida del entorno, obligatoria solo cuando el servidor tiene DEV_LOGIN_CLAVE configurada (sandbox desplegado)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  clave?: string;
}
