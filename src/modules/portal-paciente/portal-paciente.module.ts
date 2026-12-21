import { Module } from '@nestjs/common';
import { AuditoriaModule } from '../auditoria/auditoria.module';
import { AccionesTurnoController } from './controllers/acciones-turno.controller';
import { DisponibilidadEventosController } from './controllers/disponibilidad-eventos.controller';
import { PortalPacienteController } from './controllers/portal-paciente.controller';
import { TurnosMiosController } from './controllers/turnos-mios.controller';
import { PortalPacienteGuard } from './guards/portal-paciente.guard';
import { PortalPacienteRepository } from './repositories/portal-paciente.repository';
import { AccionesTurnoService } from './services/acciones-turno.service';
import { DisponibilidadEventosService } from './services/disponibilidad-eventos.service';
import { PortalPacienteService } from './services/portal-paciente.service';
import { TokenPortalService } from './services/token-portal.service';

/**
 * Portal del paciente (etapa 2, HU-2.15 a HU-2.20): OTP por WhatsApp + token
 * de portal propio (HMAC, 30 min) para autogestión de turnos, enlaces firmados
 * de una acción y stream SSE de cambios de disponibilidad. Todo @Publico: la
 * identidad es el token del endpoint correspondiente, no la sesión de usuario.
 */
@Module({
  imports: [AuditoriaModule],
  controllers: [
    PortalPacienteController,
    TurnosMiosController,
    AccionesTurnoController,
    DisponibilidadEventosController,
  ],
  providers: [
    PortalPacienteService,
    AccionesTurnoService,
    DisponibilidadEventosService,
    TokenPortalService,
    PortalPacienteGuard,
    PortalPacienteRepository,
  ],
})
export class PortalPacienteModule {}
