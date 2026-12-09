import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Observable } from 'rxjs';
import { CLAVE_ACCION_AUDITORIA, CLAVE_SIN_AUDITORIA } from './accion-auditoria.decorator';

type ResponseHttp = { locals?: Record<string, unknown> };

/**
 * Interceptor global liviano: copia la metadata de auditoría del handler a
 * res.locals para que el middleware de solicitud la lea en `res.on('finish')`.
 * Las rutas rechazadas por guards no pasan por interceptores: en ese caso el
 * middleware deriva la acción de la plantilla de la ruta.
 */
@Injectable()
export class AccionAuditoriaInterceptor implements NestInterceptor {
  constructor(private readonly reflector: Reflector) {}

  intercept(ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    const res = ctx.switchToHttp().getResponse<ResponseHttp>();
    if (res && typeof res === 'object') {
      res.locals ??= {};
      const accion = this.reflector.getAllAndOverride<string>(CLAVE_ACCION_AUDITORIA, [
        ctx.getHandler(),
        ctx.getClass(),
      ]);
      const sinAuditoria = this.reflector.getAllAndOverride<string>(CLAVE_SIN_AUDITORIA, [
        ctx.getHandler(),
        ctx.getClass(),
      ]);
      if (accion) res.locals.accionAuditoria = accion;
      if (sinAuditoria) res.locals.sinAuditoria = sinAuditoria;
    }
    return next.handle();
  }
}
