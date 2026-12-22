import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ArchivosController } from './controllers/archivos.controller';
import { ArchivosRepository } from './repositories/archivos.repository';
import { AlmacenamientoArchivosService } from './services/almacenamiento-archivos.service';
import { ArchivosService } from './services/archivos.service';
import { obtenerConfiguracion } from '../../config/configuracion.service';
import { crearDriverAlmacenamiento } from './services/almacenamiento/crear-driver-almacenamiento';
import { DRIVER_ALMACENAMIENTO_ARCHIVOS } from './services/almacenamiento/driver-almacenamiento-archivos';

@Module({
  controllers: [ArchivosController],
  providers: [
    ArchivosService,
    AlmacenamientoArchivosService,
    ArchivosRepository,
    {
      provide: DRIVER_ALMACENAMIENTO_ARCHIVOS,
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        crearDriverAlmacenamiento(obtenerConfiguracion(config)),
    },
  ],
  exports: [ArchivosService, AlmacenamientoArchivosService],
})
export class ArchivosModule {}
