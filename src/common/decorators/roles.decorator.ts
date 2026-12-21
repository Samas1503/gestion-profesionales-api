import { applyDecorators, SetMetadata } from '@nestjs/common';
import { ApiExtension } from '@nestjs/swagger';
import { Rol } from '../../modules/auth/roles';
export const CLAVE_ROLES = 'rolesPermitidos';
/** Roles permitidos. También publica `x-roles` en la operación de Swagger (D25). */
export const Roles = (...roles: Rol[]) =>
  applyDecorators(SetMetadata(CLAVE_ROLES, roles), ApiExtension('x-roles', roles));
