import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsOptional, IsString, Length } from 'class-validator';

/** TipoDocumentoAlta: codigo, nombre y obligatorio requeridos (etapa 1 §7). */
export class TipoDocumentoAltaDto {
  @ApiProperty({ minLength: 1, maxLength: 50, example: 'titulo' })
  @IsString()
  @Length(1, 50)
  codigo!: string;

  @ApiProperty({ minLength: 2, maxLength: 200, example: 'Título habilitante' })
  @IsString()
  @Length(2, 200)
  nombre!: string;

  @ApiProperty()
  @IsBoolean()
  obligatorio!: boolean;
}

/** TipoDocumentoCambios: todos opcionales, al menos uno presente. */
export class TipoDocumentoCambiosDto {
  @ApiPropertyOptional({ minLength: 1, maxLength: 50 })
  @IsOptional()
  @IsString()
  @Length(1, 50)
  codigo?: string;

  @ApiPropertyOptional({ minLength: 2, maxLength: 200 })
  @IsOptional()
  @IsString()
  @Length(2, 200)
  nombre?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  obligatorio?: boolean;
}

export class TipoDocumentoDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  codigo!: string;

  @ApiProperty()
  nombre!: string;

  @ApiProperty()
  obligatorio!: boolean;
}

export class PaginaTiposDocumentoDto {
  @ApiProperty({ type: [TipoDocumentoDto] })
  datos!: TipoDocumentoDto[];

  @ApiProperty({ nullable: true })
  siguienteCursor!: string | null;
}
