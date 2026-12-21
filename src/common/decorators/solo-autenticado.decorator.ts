import { applyDecorators, SetMetadata } from '@nestjs/common';
import { ApiExtension } from '@nestjs/swagger';
export const CLAVE_SOLO_AUTENTICADO = 'soloAutenticado';
/**
 * Ruta que exige un token válido pero no una membresía en el tenant (registro de usuario).
 * El guard de autenticación guarda el userId en contextoRequest.userIdAutenticado.
 */
export const SoloAutenticado = () =>
  applyDecorators(
    SetMetadata(CLAVE_SOLO_AUTENTICADO, true),
    ApiExtension('x-solo-autenticado', true),
  );
