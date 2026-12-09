import { mkdir } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist';
import { DbDriver, SettingsTransaccion, Trx } from '../db-driver';
import { ErrorDeBaseDeDatos } from '../errores-base-de-datos';

type ErrorPg = Error & { code?: string; constraint?: string };

export class PgliteDriver implements DbDriver {
  readonly nombre = 'pglite' as const;
  private db?: PGlite;
  constructor(private readonly dataDir: string) {}
  private cliente(): PGlite {
    if (!this.db) throw new Error('El driver PGlite no está iniciado');
    return this.db;
  }
  async iniciar(): Promise<void> {
    if (this.db) return;
    if (this.dataDir !== 'memory://') await mkdir(this.dataDir, { recursive: true });
    this.db = await PGlite.create(this.dataDir === 'memory://' ? undefined : this.dataDir, {
      extensions: { pgcrypto, btree_gist },
    });
  }
  async transaccion<T>(settings: SettingsTransaccion, fn: (trx: Trx) => Promise<T>): Promise<T> {
    const db = this.cliente();
    await db.exec('BEGIN');
    try {
      await db.exec('SET LOCAL ROLE app_user');
      await db.query(
        "select set_config('app.current_tenant_id',$1,true), set_config('app.current_user_id',$2,true), set_config('app.current_roles',$3,true), set_config('app.current_profesional_id',$4,true), set_config('app.ver_eliminados',$5,true)",
        [
          settings.tenantId ?? '',
          settings.userId ?? '',
          settings.roles.join(','),
          settings.profesionalId ?? '',
          settings.verEliminados ? 'on' : '',
        ],
      );
      const trx: Trx = {
        query: async <T = Record<string, unknown>>(sql: string, params: unknown[] = []) =>
          (await db.query(sql, params)).rows as T[],
      };
      const resultado = await fn(trx);
      await db.exec('COMMIT');
      return resultado;
    } catch (error) {
      try {
        await db.exec('ROLLBACK');
      } catch {
        // La transacción ya pudo haber quedado abortada por PGlite.
      }
      const pg = error as ErrorPg;
      if (pg?.code) throw new ErrorDeBaseDeDatos(pg.message, pg.code, pg.constraint);
      throw error;
    }
  }
  async consultarComoAdministrador<T = Record<string, unknown>>(
    sql: string,
    params: unknown[] = [],
  ): Promise<T[]> {
    return (await this.cliente().query(sql, params)).rows as T[];
  }
  async ejecutarMigracion(nombre: string, sql: string): Promise<void> {
    const db = this.cliente();
    await db.exec('BEGIN');
    try {
      await db.exec(sql);
      await db.query('insert into app.migraciones_aplicadas(nombre) values($1)', [nombre]);
      await db.exec('COMMIT');
    } catch (error) {
      try {
        await db.exec('ROLLBACK');
      } catch {
        // PGlite ya pudo haber abortado la transacción.
      }
      throw error;
    }
  }
  async ejecutarComoAdministrador(sql: string): Promise<void> {
    await this.cliente().exec(sql);
  }
  async cerrar(): Promise<void> {
    await this.db?.close();
    this.db = undefined;
  }
}
