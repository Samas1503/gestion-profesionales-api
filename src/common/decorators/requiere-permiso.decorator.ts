import { applyDecorators, SetMetadata } from '@nestjs/common';
import { ApiExtension } from '@nestjs/swagger';
import { actoresConAcceso } from '../../modules/permisos/matriz';

export const CLAVE_PERMISO = 'permisoRequerido';

/**
 * Exige el permiso 'recurso.accion' en el guard de roles (deny by default).
 * Publica `x-permiso` y `x-roles` en Swagger. `publico` queda afuera de esta
 * extensión: una ruta con @RequierePermiso siempre exige token aunque el mismo
 * permiso también habilite un circuito público implementado con @Publico.
 */
export const RequierePermiso = (permiso: `${string}.${string}`) =>
  applyDecorators(
    SetMetadata(CLAVE_PERMISO, permiso),
    ApiExtension('x-permiso', permiso),
    ApiExtension(
      'x-roles',
      actoresConAcceso(permiso).filter((actor) => actor !== 'publico'),
    ),
  );
