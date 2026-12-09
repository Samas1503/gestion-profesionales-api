import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { TransactionRunner } from '../../database/transaction-runner';

export type PermisoEfectivo = { codigo: string; alcance: 'si' | 'propio' };

type FilaRolPermiso = { rol: string; permiso: string; alcance: string };

/**
 * Permisos efectivos por rol, cargados de rol_permiso al iniciar (WI-U).
 * Sin fila o alcance 'a_definir' = denegado. Con varios roles, gana el alcance más amplio.
 */
@Injectable()
export class PermisosService implements OnModuleInit {
  private readonly logger = new Logger(PermisosService.name);
  private porRol = new Map<string, Map<string, 'si' | 'propio'>>();

  constructor(private readonly runner: TransactionRunner) {}

  async onModuleInit(): Promise<void> {
    await this.cargar();
  }

  async cargar(): Promise<void> {
    const filas = await this.runner.runSinTenant((trx) =>
      trx.query<FilaRolPermiso>('select rol, permiso, alcance from public.rol_permiso'),
    );
    const porRol = new Map<string, Map<string, 'si' | 'propio'>>();
    for (const fila of filas) {
      if (fila.alcance !== 'si' && fila.alcance !== 'propio') continue;
      const actual = porRol.get(fila.rol) ?? new Map<string, 'si' | 'propio'>();
      const previo = actual.get(fila.permiso);
      if (!previo || (previo === 'propio' && fila.alcance === 'si'))
        actual.set(fila.permiso, fila.alcance);
      porRol.set(fila.rol, actual);
    }
    this.porRol = porRol;
    this.logger.log(`rol_permiso cargado: ${filas.length} filas`);
  }

  permisosDe(roles: readonly string[]): PermisoEfectivo[] {
    const efectivos = new Map<string, 'si' | 'propio'>();
    for (const rol of roles) {
      const delRol = this.porRol.get(rol);
      if (!delRol) continue;
      for (const [codigo, alcance] of delRol) {
        const previo = efectivos.get(codigo);
        if (!previo || (previo === 'propio' && alcance === 'si')) efectivos.set(codigo, alcance);
      }
    }
    return [...efectivos.entries()].map(([codigo, alcance]) => ({ codigo, alcance }));
  }

  alcanceDe(roles: readonly string[], permiso: string): 'si' | 'propio' | null {
    let resultado: 'si' | 'propio' | null = null;
    for (const rol of roles) {
      const alcance = this.porRol.get(rol)?.get(permiso);
      if (alcance === 'si') return 'si';
      if (alcance === 'propio') resultado = 'propio';
    }
    return resultado;
  }
}
