import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsOptional } from 'class-validator';
import { PaginacionQueryDto } from '../../../common/pagination/paginacion-query.dto';

export class UsuarioItemDto {
  @ApiProperty() userId!: string;
  @ApiProperty() nombreVisible!: string;
  @ApiProperty({ required: false, nullable: true }) email!: string | null;
  @ApiProperty() estado!: string;
  @ApiProperty() estadoValidacion!: string;
  @ApiProperty({ type: [String] }) roles!: string[];
}

export class PaginaUsuariosDto {
  @ApiProperty({ type: [UsuarioItemDto] }) datos!: UsuarioItemDto[];
  @ApiProperty({ nullable: true }) siguienteCursor!: string | null;
}

export class ListarUsuariosQueryDto extends PaginacionQueryDto {
  @ApiProperty({ required: false, enum: ['pendiente', 'validado', 'rechazado'] })
  @IsOptional()
  @IsIn(['pendiente', 'validado', 'rechazado'])
  estadoValidacion?: 'pendiente' | 'validado' | 'rechazado';
}

export class RegistroRespuestaDto {
  @ApiProperty() userId!: string;
  @ApiProperty() estadoValidacion!: string;
}
