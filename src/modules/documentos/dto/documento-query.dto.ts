import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsUUID } from 'class-validator';
import { PaginacionQueryDto } from '../../../common/pagination/paginacion-query.dto';
import { EstadoDocumento, ESTADOS_DOCUMENTO } from '../entities/documento.entity';
import { EsAnioDocumento } from './documento.dto';

const ESTADOS_HABILITACION = ['habilitado', 'no_habilitado', 'pendiente'] as const;

export class ListarTiposDocumentoQueryDto extends PaginacionQueryDto {}

export class ListarDocumentosQueryDto extends PaginacionQueryDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  profesionalId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  tipoDocumentoId?: string;

  @ApiPropertyOptional({ enum: ESTADOS_DOCUMENTO })
  @IsOptional()
  @IsIn(ESTADOS_DOCUMENTO)
  estado?: EstadoDocumento;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @EsAnioDocumento()
  anio?: number;
}

export class ListarFaltantesQueryDto extends PaginacionQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @EsAnioDocumento()
  anio?: number;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  tipoDocumentoId?: string;

  @ApiPropertyOptional({ enum: ESTADOS_HABILITACION })
  @IsOptional()
  @IsIn(ESTADOS_HABILITACION)
  estadoHabilitacion?: (typeof ESTADOS_HABILITACION)[number];
}
