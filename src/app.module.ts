import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { HealthModule } from './health/health.module';
import { DatabaseModule } from './database/database.module';
import { TenantsModule } from './modules/tenants/tenants.module';
import { AuthModule } from './modules/auth/auth.module';
import { ProfesionalesModule } from './modules/profesionales/profesionales.module';
import { DocumentosModule } from './modules/documentos/documentos.module';
import { CredencialesModule } from './modules/credenciales/credenciales.module';
import { TurnosModule } from './modules/turnos/turnos.module';
import { NotificacionesModule } from './modules/notificaciones/notificaciones.module';
import { ContenidosModule } from './modules/contenidos/contenidos.module';
import { HistoriaClinicaModule } from './modules/historia-clinica/historia-clinica.module';
import { FinanzasModule } from './modules/finanzas/finanzas.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    DatabaseModule,
    HealthModule,
    TenantsModule,
    AuthModule,
    ProfesionalesModule,
    DocumentosModule,
    CredencialesModule,
    TurnosModule,
    NotificacionesModule,
    ContenidosModule,
    HistoriaClinicaModule,
    FinanzasModule,
  ],
})
export class AppModule {}
