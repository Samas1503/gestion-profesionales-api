import { DbDriver, SettingsTransaccion, Trx } from '../db-driver';

export class SupabaseDriver implements DbDriver {
  readonly nombre = 'supabase' as const;
  iniciar(): Promise<void> {
    // TODO(fase-2): pool pg con DATABASE_URL, rol app_user y sin SET ROLE persistente.
    throw new Error('Driver de base "supabase" no implementado todavía');
  }
  transaccion<T>(_settings: SettingsTransaccion, _fn: (trx: Trx) => Promise<T>): Promise<T> {
    throw new Error('Driver de base "supabase" no implementado todavía');
  }
  ejecutarComoAdministrador(): Promise<void> {
    throw new Error('Driver de base "supabase" no implementado todavía');
  }
  cerrar(): Promise<void> {
    return Promise.resolve();
  }
}
