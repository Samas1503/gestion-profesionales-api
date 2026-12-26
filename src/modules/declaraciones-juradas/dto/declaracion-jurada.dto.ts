import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  Equals,
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Length,
} from 'class-validator';
import { Transform } from 'class-transformer';
import { PaginacionQueryDto } from '../../../common/pagination/paginacion-query.dto';
import { ESTADOS_DECLARACION, MODALIDADES_ATENCION } from '../entities/declaracion-jurada.entity';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class DeclaracionJuradaTextoDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  version!: number;

  @ApiProperty({
    description:
      'Texto configurable de la declaración jurada. La versión inicial es provisional y la institución debe reemplazarla por la redacción legal definitiva.',
  })
  texto!: string;

  @ApiProperty()
  vigente!: boolean;

  @ApiProperty({ format: 'date-time' })
  creadoEn!: string;
}

export class PaginaDeclaracionJuradaTextosDto {
  @ApiProperty({ type: [DeclaracionJuradaTextoDto] })
  datos!: DeclaracionJuradaTextoDto[];

  @ApiProperty({ nullable: true })
  siguienteCursor!: string | null;
}

export class DeclaracionJuradaTextoAltaDto {
  @ApiProperty({
    minLength: 20,
    maxLength: 20000,
    description:
      'Nueva versión del texto legal. Al crearla queda vigente y la anterior pasa a histórica; las declaraciones ya firmadas conservan su snapshot.',
  })
  @Transform(trim)
  @IsString()
  @Length(20, 20000)
  texto!: string;
}

export class EvidenciaAceptacionDto {
  @ApiProperty({ nullable: true })
  ip!: string | null;

  @ApiProperty({ nullable: true })
  userAgent!: string | null;
}

export class DeclaracionJuradaDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  profesionalId!: string;

  @ApiProperty()
  textoVersion!: number;

  @ApiProperty({ description: 'Snapshot inmutable del texto aceptado en el momento de firmar.' })
  textoSnapshot!: string;

  @ApiProperty({ enum: MODALIDADES_ATENCION })
  modalidad!: (typeof MODALIDADES_ATENCION)[number];

  @ApiProperty({
    nullable: true,
    description: 'Detalle interno/legal de consultorio(s) o localidad(es). Nunca público.',
  })
  detalle!: string | null;

  @ApiProperty()
  metodo!: string;

  @ApiProperty({ type: EvidenciaAceptacionDto })
  evidencia!: EvidenciaAceptacionDto;

  @ApiProperty({ format: 'date-time' })
  aceptadaEn!: string;

  @ApiProperty({ enum: ESTADOS_DECLARACION })
  estado!: (typeof ESTADOS_DECLARACION)[number];
}

export class PaginaDeclaracionesJuradasDto {
  @ApiProperty({ type: [DeclaracionJuradaDto] })
  datos!: DeclaracionJuradaDto[];

  @ApiProperty({ nullable: true })
  siguienteCursor!: string | null;
}

export class DeclaracionJuradaPresentacionDto {
  @ApiProperty({ enum: MODALIDADES_ATENCION })
  @IsIn(MODALIDADES_ATENCION)
  modalidad!: (typeof MODALIDADES_ATENCION)[number];

  @ApiPropertyOptional({
    nullable: true,
    minLength: 2,
    maxLength: 2000,
    description:
      'Detalle interno/legal de consultorio(s) o localidad(es) de atención. Obligatorio si la modalidad incluye consultorio.',
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Length(2, 2000)
  detalle?: string | null;

  @ApiProperty({
    description: 'Aceptación expresa del texto vigente: debe ser true literalmente.',
  })
  @IsBoolean()
  @Equals(true, { message: 'la declaración jurada exige aceptación expresa del texto vigente' })
  aceptacion!: boolean;
}

export class DeclaracionesJuradasQueryDto extends PaginacionQueryDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  profesionalId?: string;

  @ApiPropertyOptional({ enum: ESTADOS_DECLARACION })
  @IsOptional()
  @IsIn(ESTADOS_DECLARACION)
  estado?: (typeof ESTADOS_DECLARACION)[number];
}
