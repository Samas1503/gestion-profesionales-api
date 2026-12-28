import { ApiProperty } from '@nestjs/swagger';
import { DatosPersonalesDto } from './datos-personales.dto';

export class ProfesionalDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'Ana Ejemplo' })
  nombreCompleto!: string;

  @ApiProperty({ example: 'MP-0001' })
  matricula!: string;

  @ApiProperty({ enum: ['habilitado', 'no_habilitado', 'pendiente'] })
  estadoHabilitacion!: 'habilitado' | 'no_habilitado' | 'pendiente';
}

export class PaginaProfesionalesDto {
  @ApiProperty({ type: [ProfesionalDto] })
  datos!: ProfesionalDto[];

  @ApiProperty({ nullable: true })
  siguienteCursor!: string | null;
}

export class FormacionDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ enum: ['especializacion', 'diploma', 'curso', 'otro'] })
  tipo!: 'especializacion' | 'diploma' | 'curso' | 'otro';

  @ApiProperty()
  titulo!: string;

  @ApiProperty()
  institucion!: string;

  @ApiProperty({ nullable: true, format: 'date' })
  fecha!: string | null;

  @ApiProperty({ nullable: true })
  anio!: number | null;

  @ApiProperty({ nullable: true, description: 'Solo en cursos' })
  horas!: number | null;

  @ApiProperty({ nullable: true })
  detalle!: string | null;

  @ApiProperty({ nullable: true, format: 'uuid' })
  documentoId!: string | null;

  @ApiProperty({
    description:
      'Hay documento de respaldo y está presentado. No implica verificación con la institución emisora.',
  })
  tieneRespaldo!: boolean;

  @ApiProperty({ enum: ['pendiente', 'validada'] })
  estadoValidacion!: 'pendiente' | 'validada';

  @ApiProperty({ nullable: true, format: 'date-time' })
  validadaEn!: string | null;
}

export class DocumentacionResumenDto {
  @ApiProperty()
  presentados!: number;

  @ApiProperty()
  faltantes!: number;
}

export class CredencialResumenDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'date-time' })
  emitidaEn!: string;
}

export class ProfesionalDetalleDto extends ProfesionalDto {
  @ApiProperty({ nullable: true })
  nombre!: string | null;

  @ApiProperty({ nullable: true })
  apellido!: string | null;

  @ApiProperty({ nullable: true, format: 'date' })
  fechaAltaMatricula!: string | null;

  @ApiProperty({ nullable: true })
  fotoUrl!: string | null;

  @ApiProperty({ nullable: true })
  lugarAtencion!: string | null;

  @ApiProperty({ nullable: true })
  localidad!: string | null;

  @ApiProperty({
    type: 'object',
    additionalProperties: {
      nullable: true,
      oneOf: [{ type: 'string' }, { type: 'number' }, { type: 'boolean' }],
    },
  })
  datos!: Record<string, string | number | boolean | null>;

  @ApiProperty({ nullable: true, format: 'uuid' })
  userId!: string | null;

  @ApiProperty({ format: 'date-time' })
  creadoEn!: string;

  @ApiProperty({ format: 'date-time' })
  actualizadoEn!: string;

  @ApiProperty({ type: DocumentacionResumenDto })
  documentacion!: DocumentacionResumenDto;

  @ApiProperty({ type: CredencialResumenDto, nullable: true })
  credencial!: CredencialResumenDto | null;

  @ApiProperty({ type: [FormacionDto] })
  formacion!: FormacionDto[];

  @ApiProperty({ type: DatosPersonalesDto, required: false })
  datosPersonales?: DatosPersonalesDto;
}

export class TipoDocumentoFaltanteDto {
  @ApiProperty()
  codigo!: string;

  @ApiProperty()
  nombre!: string;

  @ApiProperty({ enum: ['sin_presentar', 'en_revision', 'observado', 'rechazado'] })
  situacion!: 'sin_presentar' | 'en_revision' | 'observado' | 'rechazado';
}

export class LegajoPropioDto extends ProfesionalDto {
  @ApiProperty({ nullable: true })
  nombre!: string | null;

  @ApiProperty({ nullable: true })
  apellido!: string | null;

  @ApiProperty({ nullable: true, format: 'date' })
  fechaAltaMatricula!: string | null;

  @ApiProperty({ nullable: true })
  fotoUrl!: string | null;

  @ApiProperty({ nullable: true })
  lugarAtencion!: string | null;

  @ApiProperty({ nullable: true })
  localidad!: string | null;

  @ApiProperty({ type: [TipoDocumentoFaltanteDto] })
  documentacionFaltante!: TipoDocumentoFaltanteDto[];

  @ApiProperty({ type: [FormacionDto] })
  formacion!: FormacionDto[];

  @ApiProperty({ type: DatosPersonalesDto })
  datosPersonales!: DatosPersonalesDto;
}
