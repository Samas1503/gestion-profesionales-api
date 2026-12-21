import { Module } from '@nestjs/common';
import { ArchivosController } from './controllers/archivos.controller';
import { ArchivosRepository } from './repositories/archivos.repository';
import { AlmacenamientoArchivosService } from './services/almacenamiento-archivos.service';
import { ArchivosService } from './services/archivos.service';

@Module({
  controllers: [ArchivosController],
  providers: [ArchivosService, AlmacenamientoArchivosService, ArchivosRepository],
  exports: [ArchivosService, AlmacenamientoArchivosService],
})
export class ArchivosModule {}
