import { Module } from '@nestjs/common';
import { EstadisticasController } from './controllers/estadisticas.controller';
import { EstadisticasRepository } from './repositories/estadisticas.repository';
import { EstadisticasService } from './services/estadisticas.service';

@Module({
  controllers: [EstadisticasController],
  providers: [EstadisticasService, EstadisticasRepository],
})
export class EstadisticasModule {}
