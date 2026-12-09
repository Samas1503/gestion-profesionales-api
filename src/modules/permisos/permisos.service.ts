import { Injectable } from '@nestjs/common';

export type PermisoEfectivo = { codigo: string; alcance: 'si' | 'propio' };

/** Contrato compartido; WI-U lo implementa con la matriz cargada desde rol_permiso. */
@Injectable()
export class PermisosService {
  permisosDe(_roles: readonly string[]): PermisoEfectivo[] {
    // TODO(WI-U): devolver los permisos concedidos (alcance si o propio) de esos roles.
    return [];
  }
}
