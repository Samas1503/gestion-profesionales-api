import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';
import {
  ActividadReciente,
  BloqueActividad,
  BloqueContenidos,
  BloqueCredenciales,
  BloqueDocumentacion,
  BloqueLegajos,
  BloqueUsuarios,
} from '../entities/estadisticas.entity';

/** Query de GET /v1/estadisticas. `anio` solo alimenta el bloque documentacion. */
export class EstadisticasQueryDto {
  @ApiPropertyOptional({
    description:
      'Año de referencia del bloque documentacion. Default: año actual en America/Argentina/Jujuy.',
    minimum: 1900,
    maximum: 2200,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1900)
  @Max(2200)
  anio?: number;
}

export class ConteoPorEstadoLegajoDto {
  @ApiProperty() habilitado!: number;
  @ApiProperty() noHabilitado!: number;
  @ApiProperty() pendiente!: number;
}

export class ConteoPorAnioDto {
  @ApiProperty() anio!: number;
  @ApiProperty() cantidad!: number;
}

export class ConteoPorLocalidadDto {
  @ApiProperty() localidad!: string;
  @ApiProperty() cantidad!: number;
}

export class ConteoPorEspecialidadDto {
  @ApiProperty() especialidad!: string;
  @ApiProperty() cantidad!: number;
}

export class BloqueLegajosDto implements BloqueLegajos {
  @ApiProperty() total!: number;
  @ApiProperty({ type: ConteoPorEstadoLegajoDto }) porEstado!: ConteoPorEstadoLegajoDto;
  @ApiProperty({ type: [ConteoPorAnioDto] }) altasPorAnio!: ConteoPorAnioDto[];
  @ApiProperty({ type: [ConteoPorLocalidadDto] }) porLocalidad!: ConteoPorLocalidadDto[];
  @ApiProperty({ type: [ConteoPorEspecialidadDto] }) especialidades!: ConteoPorEspecialidadDto[];
  @ApiProperty({ description: 'Legajos sin fecha_alta_matricula cargada' }) sinFechaAlta!: number;
}

export class ConteoPorMesDto {
  @ApiProperty({ description: "Mes 'YYYY-MM'" }) mes!: string;
  @ApiProperty() cantidad!: number;
}

export class BloqueCredencialesDto implements BloqueCredenciales {
  @ApiProperty() habilitados!: number;
  @ApiProperty() conCredencialVigente!: number;
  @ApiProperty() sinCredencialVigente!: number;
  @ApiProperty({
    type: [ConteoPorMesDto],
    description: '12 meses continuos terminando en el mes actual (Jujuy), con ceros',
  })
  emitidasPorMes!: ConteoPorMesDto[];
}

export class FaltantePorTipoDto {
  @ApiProperty() tipoDocumentoId!: string;
  @ApiProperty() codigo!: string;
  @ApiProperty() nombre!: string;
  @ApiProperty() cantidad!: number;
}

export class BloqueDocumentacionDto implements BloqueDocumentacion {
  @ApiProperty() anio!: number;
  @ApiProperty() legajosConFaltantes!: number;
  @ApiProperty() legajosCompletos!: number;
  @ApiProperty({ type: [FaltantePorTipoDto] }) faltantesPorTipo!: FaltantePorTipoDto[];
}

export class PublicadosBorradoresDto {
  @ApiProperty() publicados!: number;
  @ApiProperty() borradores!: number;
}

export class PorTipoContenidoDto {
  @ApiProperty({ type: PublicadosBorradoresDto }) curso!: PublicadosBorradoresDto;
  @ApiProperty({ type: PublicadosBorradoresDto }) evento!: PublicadosBorradoresDto;
  @ApiProperty({ type: PublicadosBorradoresDto }) autoridad!: PublicadosBorradoresDto;
  @ApiProperty({ type: PublicadosBorradoresDto }) legislacion!: PublicadosBorradoresDto;
}

export class ConteoActividadesPorMesDto {
  @ApiProperty({ description: "Mes 'YYYY-MM'" }) mes!: string;
  @ApiProperty() cursos!: number;
  @ApiProperty() eventos!: number;
}

export class BloqueContenidosDto implements BloqueContenidos {
  @ApiProperty({ type: PorTipoContenidoDto }) porTipo!: PorTipoContenidoDto;
  @ApiProperty({ description: 'Cursos y eventos publicados cuyo fin (o inicio) no pasó' })
  proximos!: number;
  @ApiProperty({
    type: [ConteoActividadesPorMesDto],
    description: 'Cursos y eventos publicados por mes de inicio: 12 meses desde el actual (Jujuy)',
  })
  actividadesPorMes!: ConteoActividadesPorMesDto[];
}

export class ConteoPorEstadoUsuarioDto {
  @ApiProperty() pendiente!: number;
  @ApiProperty() validado!: number;
  @ApiProperty() rechazado!: number;
}

export class BloqueUsuariosDto implements BloqueUsuarios {
  @ApiProperty() total!: number;
  @ApiProperty({ type: ConteoPorEstadoUsuarioDto }) porEstado!: ConteoPorEstadoUsuarioDto;
  @ApiProperty({
    type: 'object',
    additionalProperties: { type: 'number' },
    description: 'Cantidad de membresías vigentes del tenant por rol',
  })
  porRol!: Record<string, number>;
}

export class ConteoPorDiaDto {
  @ApiProperty({ description: "Día 'YYYY-MM-DD'" }) dia!: string;
  @ApiProperty() cantidad!: number;
}

export class ActividadRecienteDto implements ActividadReciente {
  @ApiProperty() id!: string;
  @ApiProperty() ocurridoEn!: string;
  @ApiProperty() accion!: string;
  @ApiProperty() recursoTipo!: string;
  @ApiProperty({ nullable: true }) recursoId!: string | null;
  @ApiProperty({ type: [String] }) actorRoles!: string[];
}

export class BloqueActividadDto implements BloqueActividad {
  @ApiProperty({
    type: [ConteoPorDiaDto],
    description: 'Escrituras de dominio exitosas por día: 30 días continuos hasta hoy (Jujuy)',
  })
  porDia!: ConteoPorDiaDto[];
  @ApiProperty({
    type: [ActividadRecienteDto],
    description: 'Últimas 10 escrituras de dominio exitosas; sin diff, IP ni user agent',
  })
  recientes!: ActividadRecienteDto[];
}

/**
 * GET /v1/estadisticas. Cada bloque solo se computa si el actor tiene el
 * permiso de base en alcance 'si'; si no, viene en null (RN del tablero).
 */
export class EstadisticasDto {
  @ApiProperty({ description: 'ISO 8601 con offset' }) generadoEn!: string;
  @ApiProperty() anio!: number;
  @ApiProperty({ type: BloqueLegajosDto, nullable: true }) legajos!: BloqueLegajosDto | null;
  @ApiProperty({ type: BloqueCredencialesDto, nullable: true })
  credenciales!: BloqueCredencialesDto | null;
  @ApiProperty({ type: BloqueDocumentacionDto, nullable: true })
  documentacion!: BloqueDocumentacionDto | null;
  @ApiProperty({ type: BloqueContenidosDto, nullable: true })
  contenidos!: BloqueContenidosDto | null;
  @ApiProperty({ type: BloqueUsuariosDto, nullable: true })
  usuarios!: BloqueUsuariosDto | null;
  @ApiProperty({ type: BloqueActividadDto, nullable: true })
  actividad!: BloqueActividadDto | null;
}
