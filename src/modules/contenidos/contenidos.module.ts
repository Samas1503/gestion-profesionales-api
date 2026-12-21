import { Module } from '@nestjs/common';
import { ComunModule } from '../../common/comun.module';
import { ArchivosModule } from '../archivos/archivos.module';
import { ContenidosController } from './controllers/contenidos.controller';
import { ContenidosPublicosController } from './controllers/contenidos-publicos.controller';
import { ContenidosService } from './services/contenidos.service';
import { ContenidosRepository } from './repositories/contenidos.repository';

/** Contenidos del portal: administración (presidencia/secretaria) y lectura pública (etapa 3). */
@Module({
  imports: [ComunModule, ArchivosModule],
  controllers: [ContenidosController, ContenidosPublicosController],
  providers: [ContenidosService, ContenidosRepository],
  exports: [ContenidosService],
})
export class ContenidosModule {}
