import { ApiProperty } from '@nestjs/swagger';
import { IsOptional, IsString, Length, MaxLength } from 'class-validator';

/** HU-2.15: identificación por documento. El tipo es opcional: por defecto es DNI. */
export class SolicitarOtpDto {
  @ApiProperty({ required: false, example: 'DNI', description: 'Tipo de documento (default DNI)' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  documentoTipo?: string;

  @ApiProperty({ example: '30123456' })
  @IsString()
  @Length(1, 30)
  documentoNumero!: string;
}
