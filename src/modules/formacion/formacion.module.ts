import { Module } from '@nestjs/common';
import { FormacionController } from './controllers/formacion.controller';
import { FormacionRepository } from './repositories/formacion.repository';
import { FormacionService } from './services/formacion.service';

/** Formación del legajo: cursos, títulos y certificaciones (WI-N). */
@Module({
  controllers: [FormacionController],
  providers: [FormacionService, FormacionRepository],
  exports: [FormacionService],
})
export class FormacionModule {}
