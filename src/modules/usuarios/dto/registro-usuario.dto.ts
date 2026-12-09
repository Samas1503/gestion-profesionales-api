import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsOptional, IsString, Matches, MaxLength } from 'class-validator';

export class RegistroUsuarioDto {
  @ApiProperty({ description: 'Slug del tenant donde se registra' })
  @IsString()
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  tenantSlug!: string;

  @ApiProperty({ description: 'Nombre visible de la persona' })
  @IsString()
  @MaxLength(200)
  nombreVisible!: string;

  @ApiProperty({ required: false, description: 'Correo opcional (dato personal)' })
  @IsOptional()
  @IsEmail()
  @MaxLength(320)
  email?: string;
}

export class ValidarUsuarioDto {
  @ApiProperty({ enum: ['validado', 'rechazado'] })
  @IsString()
  @Matches(/^(validado|rechazado)$/)
  resultado!: 'validado' | 'rechazado';

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  motivo?: string;
}

export class AsignarRolDto {
  @ApiProperty({ description: 'Código del rol de tenant a asignar' })
  @IsString()
  @Matches(/^[a-z_]+$/)
  rol!: string;
}

export class QuitarRolDto {
  @ApiProperty({ required: false, description: 'Motivo de la baja del rol' })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  motivo?: string;
}

export class DesignarPersonalDto {
  @ApiProperty({ description: 'Usuario designado como personal administrativo' })
  @IsString()
  userId!: string;

  @ApiProperty({ enum: ['secretaria', 'tesoreria'] })
  @IsString()
  @Matches(/^(secretaria|tesoreria)$/)
  rol!: 'secretaria' | 'tesoreria';
}
