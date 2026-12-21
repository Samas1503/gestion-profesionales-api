import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional } from 'class-validator';
import { PaginacionQueryDto } from '../../../common/pagination/paginacion-query.dto';
import {
  ActividadPanelEntity,
  PanelResumenEntity,
  ProfesionalDocumentacionPendienteEntity,
  SituacionDocumentoPendiente,
  TipoActividadPanel,
} from '../entities/panel.entity';

export class ProfesionalPanelRefDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() nombreCompleto!: string;
  @ApiProperty() matricula!: string;
}

export class ActividadPanelDto {
  @ApiProperty({
    enum: [
      'legajo.crear',
      'documento.presentar',
      'documento.aprobar',
      'documento.observar',
      'documento.rechazar',
      'credencial.emitir',
      'credencial.revocar',
      'formacion.validar',
    ],
  })
  tipo!: TipoActividadPanel;

  @ApiProperty({ format: 'date-time' })
  ocurridoEn!: string;

  @ApiProperty({ type: ProfesionalPanelRefDto, nullable: true })
  profesional!: ActividadPanelEntity['profesional'];
}

export class ConteoMatriculadosDto {
  @ApiProperty() registrados!: number;
  @ApiProperty() habilitados!: number;
  @ApiProperty() noHabilitados!: number;
  @ApiProperty() pendientes!: number;
}

export class ConteoDocumentacionDto {
  @ApiProperty() incompletos!: number;
  @ApiProperty() presentacionesEnRevision!: number;
}

export class PanelResumenDto implements PanelResumenEntity {
  @ApiProperty({ format: 'date-time' }) generadoEn!: string;
  @ApiProperty({ type: ConteoMatriculadosDto }) matriculados!: PanelResumenEntity['matriculados'];
  @ApiProperty({ type: ConteoDocumentacionDto })
  documentacion!: PanelResumenEntity['documentacion'];
  @ApiProperty({ type: [ActividadPanelDto] }) actividadReciente!: ActividadPanelEntity[];
}

export class ProfesionalDocumentacionRefDto extends ProfesionalPanelRefDto {
  @ApiProperty({ enum: ['habilitado', 'no_habilitado', 'pendiente'] })
  estadoHabilitacion!: 'habilitado' | 'no_habilitado' | 'pendiente';
}

export class TipoPendienteDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() codigo!: string;
  @ApiProperty() nombre!: string;
  @ApiProperty({ enum: ['sin_presentar', 'en_revision', 'observado', 'rechazado'] })
  situacion!: SituacionDocumentoPendiente;
}

export class ProfesionalDocumentacionPendienteDto implements ProfesionalDocumentacionPendienteEntity {
  @ApiProperty({ type: ProfesionalDocumentacionRefDto })
  profesional!: ProfesionalDocumentacionPendienteEntity['profesional'];

  @ApiProperty() sinPresentar!: number;
  @ApiProperty() enRevision!: number;
  @ApiProperty() observados!: number;
  @ApiProperty() rechazados!: number;
  @ApiProperty({ type: [TipoPendienteDto] }) tiposPendientes!: TipoPendienteDto[];
}

export class PaginaProfesionalDocumentacionPendienteDto {
  @ApiProperty({ type: [ProfesionalDocumentacionPendienteDto] })
  datos!: ProfesionalDocumentacionPendienteDto[];

  @ApiProperty({ nullable: true })
  siguienteCursor!: string | null;
}

export class PanelDocumentacionFaltanteQueryDto extends PaginacionQueryDto {
  @ApiPropertyOptional({ enum: ['habilitado', 'no_habilitado', 'pendiente'] })
  @IsOptional()
  @IsIn(['habilitado', 'no_habilitado', 'pendiente'])
  estadoHabilitacion?: 'habilitado' | 'no_habilitado' | 'pendiente';
}
