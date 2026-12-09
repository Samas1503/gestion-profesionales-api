import { Global, MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { AuditoriaService } from './auditoria.service';
import { AuditoriaRepository } from './auditoria.repository';
import { AuditoriaSolicitudMiddleware } from './auditoria-solicitud.middleware';
import { AccionAuditoriaInterceptor } from './accion-auditoria.interceptor';
import { AuditoriaController } from './controllers/auditoria.controller';
import { AuditoriaConsultaService } from './services/auditoria-consulta.service';

@Global()
@Module({
  controllers: [AuditoriaController],
  providers: [
    AuditoriaConsultaService,
    AuditoriaService,
    AuditoriaRepository,
    { provide: APP_INTERCEPTOR, useClass: AccionAuditoriaInterceptor },
  ],
  exports: [AuditoriaService],
})
export class AuditoriaModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    // El middleware global de solicitud lo registra el propio módulo.
    consumer.apply(AuditoriaSolicitudMiddleware).forRoutes('*');
  }
}
