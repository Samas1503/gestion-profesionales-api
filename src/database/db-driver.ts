export const DB_DRIVER = Symbol('DB_DRIVER');
export interface Trx {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
}
export interface DbDriver {
  readonly nombre: 'pglite' | 'neon' | 'supabase';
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
