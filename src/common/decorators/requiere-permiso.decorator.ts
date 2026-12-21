import { applyDecorators, SetMetadata } from '@nestjs/common';
import { ApiExtension } from '@nestjs/swagger';
import { actoresConAcceso } from '../../modules/permisos/matriz';

export const CLAVE_PERMISO = 'permisoRequerido';

/**
 * Exige el permiso 'recurso.accion' en el guard de roles (deny by default).
 * Publica `x-permiso` y `x-roles` (actores con alcance si o propio según la MATRIZ) en Swagger.
 */
export const RequierePermiso = (permiso: `${string}.${string}`) =>
  applyDecorators(
    SetMetadata(CLAVE_PERMISO, permiso),
    ApiExtension('x-permiso', permiso),
    ApiExtension('x-roles', actoresConAcceso(permiso)),
  );
