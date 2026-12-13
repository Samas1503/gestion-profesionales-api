import { ExecutionContext, MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD, Reflector } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { HealthModule } from './health/health.module';
import { DatabaseModule } from './database/database.module';
import { TenantsModule } from './modules/tenants/tenants.module';
import { AuthModule } from './modules/auth/auth.module';
import { ProfesionalesModule } from './modules/profesionales/profesionales.module';
import { DocumentosModule } from './modules/documentos/documentos.module';
import { CredencialesModule } from './modules/credenciales/credenciales.module';
import { TurnosModule } from './modules/turnos/turnos.module';
import { NotificacionesModule } from './modules/notificaciones/notificaciones.module';
import { PortalPacienteModule } from './modules/portal-paciente/portal-paciente.module';
import { InternoModule } from './modules/interno/interno.module';
import { ContenidosModule } from './modules/contenidos/contenidos.module';
import { HistoriaClinicaModule } from './modules/historia-clinica/historia-clinica.module';
import { PermisosModule } from './modules/permisos/permisos.module';
import { UsuariosModule } from './modules/usuarios/usuarios.module';
import { PortalPublicoModule } from './modules/portal-publico/portal-publico.module';
import { FormacionModule } from './modules/formacion/formacion.module';
import { ArchivosModule } from './modules/archivos/archivos.module';
import { EstadisticasModule } from './modules/estadisticas/estadisticas.module';
import { FinanzasModule } from './modules/finanzas/finanzas.module';
import { IntegracionCalendarioModule } from './modules/integracion-calendario/integracion-calendario.module';
import { validarConfiguracion } from './config/validar-configuracion';
import { Configuracion } from './config/configuracion';
import { ComunModule } from './common/comun.module';
import { AuditoriaModule } from './modules/auditoria/auditoria.module';
import { AutenticacionGuard } from './common/guards/autenticacion.guard';
import { RolesGuard } from './common/guards/roles.guard';
import { CLAVE_LIMITE_ELEGIDO, NombreLimite } from './common/decorators/limite.decorator';
import { ContextoMiddleware } from './common/middleware/contexto.middleware';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: (env) => ({ configuracion: validarConfiguracion(env) }),
    }),
    ComunModule,
    DatabaseModule,
    AuditoriaModule,
    ThrottlerModule.forRootAsync({
      inject: [ConfigService, Reflector],
      useFactory: (config: ConfigService, reflector: Reflector) => {
        const c = config.get<Configuracion>('configuracion') as Configuracion;
        // Los límites de flujo (`reserva`, `webhook`) aplican solo donde la ruta
        // los eligió con @Limite: sin esta guarda, toda ruta sin anotar quedaría
        // sujeta al throttler más estricto (reserva = 10/min).
        const soloSiOpta =
          (nombre: NombreLimite) =>
          (contexto: ExecutionContext): boolean =>
            reflector.getAllAndOverride<NombreLimite>(CLAVE_LIMITE_ELEGIDO, [
              contexto.getHandler(),
              contexto.getClass(),
            ]) !== nombre;
        return {
          throttlers: [
            { name: 'global', ttl: 60000, limit: c.throttleGlobalPorMinuto },
            { name: 'auth', ttl: 60000, limit: c.throttleAuthPorMinuto },
            { name: 'publico', ttl: 60000, limit: c.throttlePublicoPorMinuto },
            { name: 'verificacion', ttl: 60000, limit: c.throttleVerificacionPorMinuto },
            {
              name: 'reserva',
              ttl: 60000,
              limit: c.throttleReservaPorMinuto,
              skipIf: soloSiOpta('reserva'),
            },
            {
              name: 'webhook',
              ttl: 60000,
              limit: c.throttleWebhookPorMinuto,
              skipIf: soloSiOpta('webhook'),
            },
          ],
        };
      },
    }),
    HealthModule,
    TenantsModule,
    AuthModule,
    ProfesionalesModule,
    DocumentosModule,
    CredencialesModule,
    TurnosModule,
    NotificacionesModule,
    PortalPacienteModule,
    InternoModule,
    ContenidosModule,
    HistoriaClinicaModule,
    FinanzasModule,
    IntegracionCalendarioModule,
    PermisosModule,
    UsuariosModule,
    PortalPublicoModule,
    FormacionModule,
    ArchivosModule,
    EstadisticasModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: AutenticacionGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(ContextoMiddleware).forRoutes('*');
  }
}
