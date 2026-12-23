import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsISO8601, IsOptional, Matches, MaxLength } from 'class-validator';

export class DatosPersonalesPropiosCambiosDto {
  @ApiPropertyOptional({ nullable: true, format: 'date' })
  @IsOptional()
  @IsISO8601({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  fechaNacimiento?: string | null;

  @ApiPropertyOptional({ nullable: true, maxLength: 30, example: '+540000000000' })
  @IsOptional()
  @MaxLength(30)
  telefono?: string | null;

  @ApiPropertyOptional({ nullable: true, maxLength: 254, example: 'ana.ejemplo@ejemplo.invalid' })
  @IsOptional()
  @IsEmail()
  @MaxLength(254)
  email?: string | null;

  @ApiPropertyOptional({ nullable: true, maxLength: 300 })
  @IsOptional()
  @MaxLength(300)
  domicilio?: string | null;
}

export class DatosPersonalesCambiosDto {
  @ApiPropertyOptional({ nullable: true, example: '00.000.001' })
  @IsOptional()
  @Matches(/^\d{1,2}\.?\d{3}\.?\d{3}$/)
  dni?: string | null;

  @ApiPropertyOptional({ nullable: true, format: 'date' })
  @IsOptional()
  @IsISO8601({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  fechaNacimiento?: string | null;

  @ApiPropertyOptional({ nullable: true, maxLength: 30, example: '+540000000000' })
  @IsOptional()
  @MaxLength(30)
  telefono?: string | null;

  @ApiPropertyOptional({ nullable: true, maxLength: 254, example: 'ana.ejemplo@ejemplo.invalid' })
  @IsOptional()
  @IsEmail()
  @MaxLength(254)
  email?: string | null;

  @ApiPropertyOptional({ nullable: true, maxLength: 300 })
  @IsOptional()
  @MaxLength(300)
  domicilio?: string | null;
}

export class DatosPersonalesDto {
  @ApiProperty({ nullable: true, example: '00.000.001' })
  dni!: string | null;

  @ApiProperty({ nullable: true, format: 'date' })
  fechaNacimiento!: string | null;

  @ApiProperty({ nullable: true, example: '+540000000000' })
  telefono!: string | null;

  @ApiProperty({ nullable: true, example: 'ana.ejemplo@ejemplo.invalid' })
  email!: string | null;

  @ApiProperty({ nullable: true })
  domicilio!: string | null;
}
