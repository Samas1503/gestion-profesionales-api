import { Module } from '@nestjs/common';
import { ProfesionalesController } from './controllers/profesionales.controller';
import { ProfesionalesRepository } from './repositories/profesionales.repository';
import { ProfesionalesService } from './services/profesionales.service';

@Module({
  controllers: [ProfesionalesController],
  providers: [ProfesionalesService, ProfesionalesRepository],
  exports: [ProfesionalesService],
})
export class ProfesionalesModule {}
