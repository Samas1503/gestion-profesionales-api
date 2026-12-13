import { ApiProperty } from '@nestjs/swagger';

export class ProfesionalMinDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ example: 'Dra. María Pérez' }) nombreCompleto!: string;
}

/** Turno del paciente con el mínimo de la spec: profesional, inicio, fin, estado. */
export class TurnoPacienteDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() inicio!: string;
  @ApiProperty() fin!: string;
  @ApiProperty({ example: 'nuevo' }) estado!: string;
  @ApiProperty({ type: ProfesionalMinDto }) profesional!: ProfesionalMinDto;
}

export class ListaTurnosPacienteDto {
  @ApiProperty({ type: [TurnoPacienteDto] }) datos!: TurnoPacienteDto[];
}

/** Token de portal de 30 minutos (Bearer en las rutas /mios). */
export class SesionPortalDto {
  @ApiProperty() tokenPortal!: string;
  @ApiProperty({ format: 'date-time' }) expiraEn!: string;
}

/** Estado resultante de un enlace firmado + lo mínimo para seguir el flujo (profesionalId). */
export class AccionTurnoResultadoDto {
  @ApiProperty({ enum: ['confirmar', 'reprogramar'] }) accion!: 'confirmar' | 'reprogramar';
  @ApiProperty({ format: 'uuid' }) turnoId!: string;
  @ApiProperty({ format: 'uuid' }) profesionalId!: string;
  @ApiProperty({ example: 'confirmado' }) estado!: string;
  @ApiProperty() inicio!: string;
  @ApiProperty() fin!: string;
}
