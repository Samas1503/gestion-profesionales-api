import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsString, Matches } from 'class-validator';

export class VinculacionGoogleDto {
  @ApiProperty({ example: 'colegio-podologos-jujuy' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsString()
  @Matches(/^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/)
  tenantSlug!: string;
}

export class VinculacionGoogleRespuestaDto {
  @ApiProperty({ example: true }) vinculada!: true;
}
