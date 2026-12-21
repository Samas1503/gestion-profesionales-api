import { applyDecorators, SetMetadata } from '@nestjs/common';
import { ApiExtension } from '@nestjs/swagger';
export const CLAVE_PUBLICO = 'esPublico';
/** Ruta sin autenticación. Publica `x-roles: ["publico"]` en Swagger (D25). */
export const Publico = () =>
  applyDecorators(SetMetadata(CLAVE_PUBLICO, true), ApiExtension('x-roles', ['publico']));
