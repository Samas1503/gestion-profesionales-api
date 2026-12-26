import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../database/database.module';
import { AuditoriaModule } from '../auditoria/auditoria.module';
import { ClinicaRepository } from './repositories/clinica.repository';
import { HistoriasService } from './services/historias.service';
import { EncuentrosService } from './services/encuentros.service';
import { AtencionService } from './services/atencion.service';
import { ConsentimientosService } from './services/consentimientos.service';
import { AfeccionesService } from './services/afecciones.service';
import { CatalogosClinicosService } from './services/catalogos-clinicos.service';
import { EsquemaPlantillaService } from './services/esquema-plantilla.service';
import { MaterializacionService } from './services/materializacion.service';
import { PlantillasHcService } from './services/plantillas-hc.service';
import { HistoriasController } from './controllers/historias.controller';
import { EncuentrosController } from './controllers/encuentros.controller';
import { ConsentimientosController } from './controllers/consentimientos.controller';
import { AtencionController } from './controllers/atencion.controller';
import { CatalogosClinicosController } from './controllers/catalogos-clinicos.controller';
import {
  PlantillaHcVersionesController,
  PlantillasHcController,
} from './controllers/plantillas-hc.controller';

/**
 * Núcleo clínico de la etapa 4 (ADR 0020/0022): historia clínica digital
 * genérica con plantillas configurables, encuentros con invariante CIE-10,
 * afecciones como linaje append-only, consentimientos y catálogos.
 */
@Module({
  imports: [DatabaseModule, AuditoriaModule],
  controllers: [
    HistoriasController,
    EncuentrosController,
    ConsentimientosController,
    AtencionController,
    CatalogosClinicosController,
    PlantillasHcController,
    PlantillaHcVersionesController,
  ],
  providers: [
    ClinicaRepository,
    EsquemaPlantillaService,
    MaterializacionService,
    CatalogosClinicosService,
    HistoriasService,
    EncuentrosService,
    AtencionService,
    ConsentimientosService,
    AfeccionesService,
    PlantillasHcService,
  ],
  exports: [HistoriasService],
})
export class HistoriaClinicaModule {}
