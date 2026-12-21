import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { contextoRequest, Sesion } from '../contexto/contexto-request';
export const SesionActual = createParamDecorator((_d: unknown, _ctx: ExecutionContext): Sesion =>
  contextoRequest.requerirSesion(),
);
