import { Module } from '@nestjs/common';
import { CredencialesController, VerificacionController } from './credenciales.controller';
import { CredencialesService } from './credenciales.service';

@Module({
  controllers: [CredencialesController, VerificacionController],
  providers: [CredencialesService],
})
export class CredencialesModule {}
