import { Module } from '@nestjs/common';
import { AgendaController } from './controllers/agenda.controller';
import { PacientesController } from './controllers/pacientes.controller';
import { TurnosController } from './controllers/turnos.controller';
import { TurnosPublicosController } from './controllers/turnos-publicos.controller';
import { IdempotenciaReservaInterceptor } from './interceptors/idempotencia-reserva.interceptor';
import { AgendaRepository } from './repositories/agenda.repository';
import { TurnosRepository } from './repositories/turnos.repository';
import { AgendaService } from './services/agenda.service';
import { TurnosService } from './services/turnos.service';
import { HistoriaClinicaModule } from '../historia-clinica/historia-clinica.module';

/**
 * Agenda de turnos (etapa 2): fichas públicas por :tenantSlug (lista de
 * profesionales con agenda, disponibilidad y reserva por DNI con
 * Idempotency-Key) y la agenda autenticada del profesional (turnos,
 * transiciones, horarios y bloqueos). Las reglas de hueco/solape viven en las
 * funciones tenant-local SECURITY DEFINER del pack agenda.
 */
@Module({
  imports: [HistoriaClinicaModule],
  controllers: [TurnosPublicosController, TurnosController, PacientesController, AgendaController],
  providers: [
    TurnosService,
    AgendaService,
    TurnosRepository,
    AgendaRepository,
    IdempotenciaReservaInterceptor,
  ],
})
export class TurnosModule {}
