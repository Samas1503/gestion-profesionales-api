import { Module } from '@nestjs/common';
import { ProfesionalesModule } from '../profesionales/profesionales.module';
import { IdempotenciaReservaInterceptor } from '../turnos/interceptors/idempotencia-reserva.interceptor';
import { SolicitudesMatriculacionPublicasController } from './controllers/solicitudes-matriculacion-publicas.controller';
import { SolicitudesMatriculacionController } from './controllers/solicitudes-matriculacion.controller';
import { SolicitudesMatriculacionRepository } from './repositories/solicitudes-matriculacion.repository';
import { SolicitudesMatriculacionService } from './services/solicitudes-matriculacion.service';

@Module({
  imports: [ProfesionalesModule],
  controllers: [SolicitudesMatriculacionPublicasController, SolicitudesMatriculacionController],
  providers: [
    SolicitudesMatriculacionService,
    SolicitudesMatriculacionRepository,
    IdempotenciaReservaInterceptor,
  ],
})
export class SolicitudesMatriculacionModule {}
