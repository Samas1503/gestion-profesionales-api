import { Module } from '@nestjs/common';
import { SugerenciasController } from './controllers/sugerencias.controller';
import { SugerenciasRepository } from './repositories/sugerencias.repository';
import { SugerenciasService } from './services/sugerencias.service';

@Module({
  controllers: [SugerenciasController],
  providers: [SugerenciasService, SugerenciasRepository],
})
export class SugerenciasModule {}
