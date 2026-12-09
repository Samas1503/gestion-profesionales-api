import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { CLAVE_PUBLICO } from '../decorators/publico.decorator';
import { CLAVE_ROLES } from '../decorators/roles.decorator';
import { contextoRequest } from '../contexto/contexto-request';
import { ErrorDeDominio } from '../errors/error-de-dominio';
import { Rol } from '../../modules/auth/roles';
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}
  canActivate(ctx: ExecutionContext) {
    if (this.reflector.getAllAndOverride(CLAVE_PUBLICO, [ctx.getHandler(), ctx.getClass()]))
      return true;
    const roles = this.reflector.getAllAndOverride<Rol[]>(CLAVE_ROLES, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    if (!roles?.length) throw new ErrorDeDominio('SIN_PERMISO');
    const actual = contextoRequest.obtener()?.sesion;
    if (!actual || !roles.some((r) => actual.roles.includes(r)))
      throw new ErrorDeDominio('SIN_PERMISO');
    return true;
  }
}
