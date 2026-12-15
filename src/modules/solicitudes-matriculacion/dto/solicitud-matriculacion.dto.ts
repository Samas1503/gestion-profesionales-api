import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  Length,
  Matches,
  ValidateNested,
} from 'class-validator';
import { PaginacionQueryDto } from '../../../common/pagination/paginacion-query.dto';
import { EstadoSolicitudMatriculacion } from '../entities/solicitud-matriculacion.entity';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class DocumentoDeclaradoDto {
  @ApiProperty({ minLength: 2, maxLength: 60, example: 'titulo' })
  @Transform(trim)
  @IsString()
  @Length(2, 60)
  tipo!: string;

  @ApiPropertyOptional({ maxLength: 300 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Length(1, 300)
  detalle?: string;
}

export class SolicitudMatriculacionAltaDto {
  @ApiProperty({ minLength: 2, maxLength: 200, example: 'Ana Ejemplo' })
  @Transform(trim)
  @IsString()
  @Length(2, 200)
  nombreCompleto!: string;

  @ApiProperty({ format: 'email', maxLength: 254, example: 'ana@ejemplo.invalid' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail()
  @Length(3, 254)
  email!: string;

  @ApiProperty({ example: '+5493884000000' })
  @Transform(trim)
  @IsString()
  @Matches(/^\+[1-9][0-9]{7,14}$/)
  telefono!: string;

  @ApiProperty({ type: [DocumentoDeclaradoDto], minItems: 1, maxItems: 10 })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => DocumentoDeclaradoDto)
  documentos!: DocumentoDeclaradoDto[];
}

export class SolicitudMatriculacionRecibidaDto {
  @ApiProperty({ example: true })
  recibida!: true;
}

export class DocumentoDeclaradoRespuestaDto {
  @ApiProperty() tipo!: string;
  @ApiProperty({ nullable: true }) detalle!: string | null;
}

export class SolicitudMatriculacionDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() nombreCompleto!: string;
  @ApiProperty() email!: string;
  @ApiProperty() telefono!: string;
  @ApiProperty({ enum: ['nueva', 'observada', 'aprobada', 'rechazada'] })
  estado!: EstadoSolicitudMatriculacion;
  @ApiProperty({ type: [DocumentoDeclaradoRespuestaDto] })
  documentos!: DocumentoDeclaradoRespuestaDto[];
  @ApiProperty({ nullable: true }) motivoResolucion!: string | null;
  @ApiProperty({ nullable: true, format: 'uuid' }) profesionalId!: string | null;
  @ApiProperty({ format: 'date-time' }) creadoEn!: string;
  @ApiProperty({ nullable: true, format: 'date-time' }) resueltaEn!: string | null;
}

export class PaginaSolicitudesMatriculacionDto {
  @ApiProperty({ type: [SolicitudMatriculacionDto] })
  datos!: SolicitudMatriculacionDto[];
  @ApiProperty({ nullable: true }) siguienteCursor!: string | null;
}

export class ListSolicitudesMatriculacionQueryDto extends PaginacionQueryDto {
  @ApiPropertyOptional({ enum: ['nueva', 'observada', 'aprobada', 'rechazada'] })
  @IsOptional()
  @IsIn(['nueva', 'observada', 'aprobada', 'rechazada'])
  estado?: EstadoSolicitudMatriculacion;
}

export class SolicitudMatriculacionResolucionDto {
  @ApiProperty({ enum: ['aprobada', 'observada', 'rechazada'] })
  @IsIn(['aprobada', 'observada', 'rechazada'])
  resolucion!: 'aprobada' | 'observada' | 'rechazada';

  @ApiPropertyOptional({ minLength: 2, maxLength: 1000 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Length(2, 1000)
  motivo?: string;

  @ApiPropertyOptional({ pattern: '^[A-Za-z0-9./-]+$', minLength: 1, maxLength: 30 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Length(1, 30)
  @Matches(/^[A-Za-z0-9./-]+$/)
  matricula?: string;
}
