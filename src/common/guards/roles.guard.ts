import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { CLAVE_PUBLICO } from '../decorators/publico.decorator';
import { CLAVE_ROLES } from '../decorators/roles.decorator';
import { CLAVE_PERMISO } from '../decorators/requiere-permiso.decorator';
import { CLAVE_SOLO_AUTENTICADO } from '../decorators/solo-autenticado.decorator';
import { contextoRequest } from '../contexto/contexto-request';
import { ErrorDeDominio } from '../errors/error-de-dominio';
import { Rol } from '../../modules/auth/roles';
import { PermisosService } from '../../modules/permisos/permisos.service';

/**
 * Guard de permisos (capa 1). Deny by default:
 * - @Publico() pasa sin sesión.
 * - @SoloAutenticado() pasa con token verificado aunque no haya membresía.
 * - @RequierePermiso('recurso.accion') exige el permiso en los roles de la sesión
 *   y deja sesion.permisos (con el alcance) en el contexto.
 * - @Roles(...) se sigue aplicando por compatibilidad con los stubs.
 * - Sin ninguno de los anteriores: 403 SIN_PERMISO.
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly permisos: PermisosService,
  ) {}

  canActivate(ctx: ExecutionContext): boolean {
    const objetivos = [ctx.getHandler(), ctx.getClass()];
    if (this.reflector.getAllAndOverride(CLAVE_PUBLICO, objetivos)) return true;

    if (this.reflector.getAllAndOverride(CLAVE_SOLO_AUTENTICADO, objetivos)) {
      if (contextoRequest.obtener()?.userIdAutenticado) return true;
      throw new ErrorDeDominio('SIN_PERMISO');
    }

    const sesion = contextoRequest.obtener()?.sesion;

    const permiso = this.reflector.getAllAndOverride<string>(CLAVE_PERMISO, objetivos);
    if (permiso) {
      if (!sesion) throw new ErrorDeDominio('SIN_PERMISO');
      const efectivos = this.permisos.permisosDe(sesion.roles);
      if (!efectivos.some((p) => p.codigo === permiso)) throw new ErrorDeDominio('SIN_PERMISO');
      sesion.permisos = efectivos;
      return true;
    }

    const roles = this.reflector.getAllAndOverride<Rol[]>(CLAVE_ROLES, objetivos);
    if (roles?.length) {
      if (!sesion || !roles.some((r) => sesion.roles.includes(r)))
        throw new ErrorDeDominio('SIN_PERMISO');
      return true;
    }

    throw new ErrorDeDominio('SIN_PERMISO');
  }
}
