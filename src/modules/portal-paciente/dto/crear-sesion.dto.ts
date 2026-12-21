import { ApiProperty } from '@nestjs/swagger';
import { IsString, Matches } from 'class-validator';
import { SolicitarOtpDto } from './solicitar-otp.dto';

/** HU-2.15: validación del código OTP recibido por WhatsApp. */
export class CrearSesionDto extends SolicitarOtpDto {
  @ApiProperty({ example: '482916', description: 'Código de 6 dígitos vigente por 10 minutos' })
  @IsString()
  @Matches(/^\d{6}$/)
  codigo!: string;
}
