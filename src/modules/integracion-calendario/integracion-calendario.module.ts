import { Module } from '@nestjs/common';
import { CalendarioController } from './controllers/calendario.controller';
import { GOOGLE_CALENDAR_CLIENT } from './providers/google-calendar.client';
import { GoogleCalendarHttpClient } from './providers/google-calendar-http.client';
import { CalendarioRepository } from './repositories/calendario.repository';
import { CalendarioWorkerService } from './services/calendario-worker.service';
import { CifradoTokensService } from './services/cifrado-tokens.service';
import { ConexionCalendarioService } from './services/conexion-calendario.service';
import { OauthCalendarioService } from './services/oauth-calendario.service';
import { RevocacionCalendarioService } from './services/revocacion-calendario.service';

/**
 * Integración Google Calendar por profesional (etapa 2, anexo).
 *
 * Conexión OAuth opt-in por profesional con `calendar.app.created`, eventos
 * espejo mínimos (título `Turno` + horarios + zona) sincronizados por outbox,
 * refresh token en cifrado envelope y revocación best effort. El cliente HTTP
 * es reemplazable por `GOOGLE_CALENDAR_CLIENT` en tests.
 */
@Module({
  controllers: [CalendarioController],
  providers: [
    CalendarioRepository,
    CifradoTokensService,
    ConexionCalendarioService,
    OauthCalendarioService,
    RevocacionCalendarioService,
    CalendarioWorkerService,
    { provide: GOOGLE_CALENDAR_CLIENT, useClass: GoogleCalendarHttpClient },
  ],
  exports: [CalendarioWorkerService, GOOGLE_CALENDAR_CLIENT],
})
export class IntegracionCalendarioModule {}
