export const DB_DRIVER = Symbol('DB_DRIVER');
export interface Trx {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
}
export interface DbDriver {
  readonly nombre: 'pglite' | 'neon';
  iniciar(): Promise<void>;
  transaccion<T>(settings: SettingsTransaccion, fn: (trx: Trx) => Promise<T>): Promise<T>;
  ejecutarComoAdministrador(sql: string): Promise<void>;
  cerrar(): Promise<void>;
}
export type SettingsTransaccion = {
  tenantId: string | null;
  userId: string | null;
  roles: readonly string[];
  profesionalId: string | null;
  /** Permite ver filas con borrado lógico (solo borrar, restaurar e incluirEliminados). */
  verEliminados?: boolean;
};

/** Error controlado: el tenant existe pero no tiene un schema activo provisionado (ADR 0020). */
export class ErrorTenantSinSchema extends Error {
  constructor(public readonly tenantId: string) {
    super('El tenant no tiene un schema activo provisionado');
    this.name = 'ErrorTenantSinSchema';
  }
}

/** Pista de registro de una migración: global (control plane) o fan-out por tenant. */
export type DestinoMigracion =
  | { readonly tipo: 'global' }
  | { readonly tipo: 'tenant'; readonly tenantId: string; readonly schemaNombre: string };

export interface DbDriverAdministrador extends DbDriver {
  consultarComoAdministrador<T = Record<string, unknown>>(
    sql: string,
    params?: unknown[],
  ): Promise<T[]>;
  ejecutarMigracion(nombre: string, sql: string, destino?: DestinoMigracion): Promise<void>;
}
