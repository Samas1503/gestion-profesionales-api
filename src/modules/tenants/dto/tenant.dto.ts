import { ApiProperty } from '@nestjs/swagger';

/** Respuesta de `GET /v1/tenants/actual` (etapa 0 §7). */
export class TenantDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'colegio-podologos-jujuy' })
  slug!: string;

  @ApiProperty({ example: 'Colegio Demo' })
  nombre!: string;

  @ApiProperty({ example: 'colegio' })
  tipo!: string;

  @ApiProperty({ example: 'America/Argentina/Jujuy' })
  zonaHoraria!: string;
}
