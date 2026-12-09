import { Module } from '@nestjs/common';
import { CredencialesController } from './controllers/credenciales.controller';
import { VerificacionController } from './controllers/verificacion.controller';
import { CredencialesService } from './services/credenciales.service';
import { CredencialesRepository } from './repositories/credenciales.repository';

@Module({
  controllers: [CredencialesController, VerificacionController],
  providers: [CredencialesService, CredencialesRepository],
})
export class CredencialesModule {}
