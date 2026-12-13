import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { SesionPortal } from '../entities/portal-paciente.entity';

/** Sesión de portal verificada por PortalPacienteGuard (tenant + documento del token). */
export const PortalActual = createParamDecorator(
  (_datos: unknown, contexto: ExecutionContext): SesionPortal => {
    const req = contexto.switchToHttp().getRequest<{ portalPaciente: SesionPortal }>();
    return req.portalPaciente;
  },
);
