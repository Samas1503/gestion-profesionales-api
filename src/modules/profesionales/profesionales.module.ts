import { Module } from '@nestjs/common';
import { DocumentosModule } from '../documentos/documentos.module';
import { ProfesionalesController } from './controllers/profesionales.controller';
import { ProfesionalesRepository } from './repositories/profesionales.repository';
import { ProfesionalesService } from './services/profesionales.service';

@Module({
  imports: [DocumentosModule],
  controllers: [ProfesionalesController],
  providers: [ProfesionalesService, ProfesionalesRepository],
  exports: [ProfesionalesService, ProfesionalesRepository],
})
export class ProfesionalesModule {}
