import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, Length, Matches } from 'class-validator';
import { PaginacionQueryDto } from '../../../common/pagination/paginacion-query.dto';

/**
 * Ítem del padrón público: nombre, matrícula y localidad minimizada (RN-3.1,
 * RN-3.23), jamás `id`, contacto, domicilio ni lugar de atención exacto.
 */
export class PadronItemDto {
  @ApiProperty()
  nombreCompleto!: string;

  @ApiProperty()
  matricula!: string;

  @ApiProperty({ nullable: true })
  localidad!: string | null;
}

export class PaginaPadronDto {
  @ApiProperty({ type: [PadronItemDto] })
  datos!: PadronItemDto[];

  @ApiProperty({ nullable: true })
  siguienteCursor!: string | null;
}

export class PadronPublicoQueryDto extends PaginacionQueryDto {
  @ApiPropertyOptional({
    description: 'Prefijo de nombre o matrícula, de 2 a 50 caracteres',
    minLength: 2,
    maxLength: 50,
  })
  @IsOptional()
  @IsString()
  @Length(2, 50)
  q?: string;

  @ApiPropertyOptional({
    description: 'Matrícula exacta (se normaliza: sin espacios, en mayúsculas)',
    minLength: 1,
    maxLength: 30,
  })
  @IsOptional()
  @IsString()
  @Length(1, 30)
  @Matches(/^[A-Za-z0-9./-]+$/, { message: 'matricula tiene caracteres inválidos' })
  matricula?: string;
}
