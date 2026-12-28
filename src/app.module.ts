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
import { PanelModule } from './modules/panel/panel.module';
import { SolicitudesMatriculacionModule } from './modules/solicitudes-matriculacion/solicitudes-matriculacion.module';
import { SugerenciasModule } from './modules/sugerencias/sugerencias.module';
import { PortalPacienteModule } from './modules/portal-paciente/portal-paciente.module';
import { InternoModule } from './modules/interno/interno.module';
import { ContenidosModule } from './modules/contenidos/contenidos.module';
import { ConvocatoriasModule } from './modules/convocatorias/convocatorias.module';
import { DeclaracionesJuradasModule } from './modules/declaraciones-juradas/declaraciones-juradas.module';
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
          (...nombres: string[]) =>
          (contexto: ExecutionContext): boolean => {
            const elegido = reflector.getAllAndOverride<NombreLimite>(CLAVE_LIMITE_ELEGIDO, [
              contexto.getHandler(),
              contexto.getClass(),
            ]);
            return !elegido || !nombres.includes(elegido);
          };
        return {
          throttlers: [
            { name: 'global', ttl: 60000, limit: c.throttleGlobalPorMinuto },
            {
              name: 'auth',
              ttl: 60000,
              limit: c.throttleAuthPorMinuto,
              skipIf: soloSiOpta('auth'),
            },
            {
              name: 'publico',
              ttl: 60000,
              limit: c.throttlePublicoPorMinuto,
              skipIf: soloSiOpta('publico'),
            },
            {
              name: 'verificacion',
              ttl: 60000,
              limit: c.throttleVerificacionPorMinuto,
              skipIf: soloSiOpta('verificacion'),
            },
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
            {
              name: 'formulario',
              ttl: 60000,
              limit: c.throttleFormularioPorMinuto,
              skipIf: soloSiOpta('formulario'),
            },
            {
              // Segundo cupo del mismo grupo: al optar por `formulario` aplican
              // ambos, el por minuto y el diario.
              name: 'formulario-dia',
              ttl: 24 * 60 * 60000,
              limit: c.throttleFormularioPorDia,
              skipIf: soloSiOpta('formulario'),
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
    PanelModule,
    SolicitudesMatriculacionModule,
    SugerenciasModule,
    PortalPacienteModule,
    InternoModule,
    ContenidosModule,
    ConvocatoriasModule,
    DeclaracionesJuradasModule,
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
