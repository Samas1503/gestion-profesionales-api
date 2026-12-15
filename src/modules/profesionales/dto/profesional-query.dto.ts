import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, Length } from 'class-validator';
import { PaginacionQueryDto } from '../../../common/pagination/paginacion-query.dto';

export class ListProfesionalesQueryDto extends PaginacionQueryDto {
  @ApiPropertyOptional({
    minLength: 2,
    maxLength: 50,
    description: 'Prefijo de nombre completo o matrícula, sin distinguir mayúsculas',
  })
  @IsOptional()
  @IsString()
  @Length(2, 50)
  q?: string;

  @ApiPropertyOptional({ enum: ['habilitado', 'no_habilitado', 'pendiente'] })
  @IsOptional()
  @IsIn(['habilitado', 'no_habilitado', 'pendiente'])
  estadoHabilitacion?: 'habilitado' | 'no_habilitado' | 'pendiente';
}

export class ExportProfesionalesQueryDto {
  @ApiPropertyOptional({ enum: ['csv'], default: 'csv' })
  @IsOptional()
  @IsIn(['csv'])
  formato?: 'csv';

  @ApiPropertyOptional({ enum: ['habilitado', 'no_habilitado', 'pendiente'] })
  @IsOptional()
  @IsIn(['habilitado', 'no_habilitado', 'pendiente'])
  estadoHabilitacion?: 'habilitado' | 'no_habilitado' | 'pendiente';
}
