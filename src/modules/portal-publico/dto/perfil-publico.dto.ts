import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, Length } from 'class-validator';
import { PaginacionQueryDto } from '../../../common/pagination/paginacion-query.dto';
import { EstadoHabilitacionPublica, TipoFormacion } from '../entities/portal-publico.entity';

/**
 * Lista blanca explícita de campos públicos (D20): nunca dni, fechaNacimiento,
 * telefono, email, domicilio, lugarAtencion, datos ni userId.
 */
export class PerfilPublicoResumenDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  nombreCompleto!: string;

  @ApiProperty()
  matricula!: string;

  @ApiProperty({ enum: ['habilitado', 'no_habilitado', 'pendiente'] })
  estadoHabilitacion!: EstadoHabilitacionPublica;

  @ApiProperty({ nullable: true })
  fotoUrl!: string | null;

  @ApiProperty({ nullable: true })
  localidad!: string | null;
}

export class FormacionPublicaDto {
  @ApiProperty({ enum: ['especializacion', 'diploma', 'curso', 'otro'] })
  tipo!: TipoFormacion;

  @ApiProperty()
  titulo!: string;

  @ApiProperty()
  institucion!: string;

  @ApiProperty({ format: 'date', nullable: true })
  fecha!: string | null;

  @ApiProperty({ nullable: true })
  anio!: number | null;

  @ApiProperty({ nullable: true })
  horas!: number | null;

  @ApiProperty({ nullable: true })
  detalle!: string | null;

  @ApiProperty({
    description:
      'Hay documento de respaldo presentado. No implica verificación con la institución emisora.',
  })
  tieneRespaldo!: boolean;
}

export class PerfilPublicoDto extends PerfilPublicoResumenDto {
  @ApiProperty({ type: [FormacionPublicaDto] })
  formacion!: FormacionPublicaDto[];
}

export class PaginaPerfilPublicoResumenDto {
  @ApiProperty({ type: [PerfilPublicoResumenDto] })
  datos!: PerfilPublicoResumenDto[];

  @ApiProperty({ nullable: true })
  siguienteCursor!: string | null;
}

export class PerfilesPublicosQueryDto extends PaginacionQueryDto {
  @ApiPropertyOptional({
    description: 'Prefijo de nombre o matrícula, de 2 a 50 caracteres',
    minLength: 2,
    maxLength: 50,
  })
  @IsOptional()
  @IsString()
  @Length(2, 50)
  q?: string;
}
