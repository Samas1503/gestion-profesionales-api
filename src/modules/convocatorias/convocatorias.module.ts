import { Module } from '@nestjs/common';
import { CursorService } from '../../common/pagination/cursor.service';
import { ConvocatoriasController } from './controllers/convocatorias.controller';
import { DisertantesController } from './controllers/disertantes.controller';
import { InscripcionesController } from './controllers/inscripciones.controller';
import { ConvocatoriasRepository } from './repositories/convocatorias.repository';
import { ConvocatoriasService } from './services/convocatorias.service';

/** Convocatorias, disertantes e inscripciones de cursos (etapa 3, anexo). */
@Module({
  controllers: [DisertantesController, ConvocatoriasController, InscripcionesController],
  providers: [ConvocatoriasService, ConvocatoriasRepository, CursorService],
})
export class ConvocatoriasModule {}
