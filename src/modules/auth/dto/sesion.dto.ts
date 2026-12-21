import { ApiProperty } from '@nestjs/swagger';
import { ROLES, Rol } from '../roles';

export class TenantDeSesionDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'colegio-podologos-jujuy' })
  slug!: string;

  @ApiProperty({ example: 'Colegio Demo' })
  nombre!: string;
}

export class PermisoEfectivoDto {
  @ApiProperty({ example: 'legajos.leer' })
  codigo!: string;

  @ApiProperty({ enum: ['si', 'propio'] })
  alcance!: 'si' | 'propio';
}

/** Respuesta de `GET /v1/auth/me` (etapa 0 §7). */
export class SesionDto {
  @ApiProperty({ format: 'uuid' })
  userId!: string;

  @ApiProperty({ type: TenantDeSesionDto })
  tenant!: TenantDeSesionDto;

  @ApiProperty({ enum: ROLES, isArray: true })
  roles!: Rol[];

  @ApiProperty({ type: [PermisoEfectivoDto] })
  permisos!: PermisoEfectivoDto[];

  @ApiProperty({ format: 'uuid', nullable: true })
  profesionalId!: string | null;

  @ApiProperty({
    description:
      'true si la pantalla de primer ingreso (mantener o cambiar la contraseña inicial) todavía no se resolvió. false cuando la cuenta no usa contraseña propia.',
  })
  debeOfrecerCambio!: boolean;
}
