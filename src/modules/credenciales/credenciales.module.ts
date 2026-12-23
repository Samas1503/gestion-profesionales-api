import { Module } from '@nestjs/common';
import { CredencialesController } from './controllers/credenciales.controller';
import { CredencialesListadoController } from './controllers/credenciales-listado.controller';
import { VerificacionController } from './controllers/verificacion.controller';
import { CredencialesService } from './services/credenciales.service';
import { CredencialesRepository } from './repositories/credenciales.repository';

@Module({
  controllers: [CredencialesController, CredencialesListadoController, VerificacionController],
  providers: [CredencialesService, CredencialesRepository],
})
export class CredencialesModule {}
