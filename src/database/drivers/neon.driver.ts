import { Pool, PoolClient } from 'pg';
import {
  DbDriverAdministrador,
  DestinoMigracion,
  ErrorTenantSinSchema,
  SettingsTransaccion,
  Trx,
} from '../db-driver';
import { ErrorDeBaseDeDatos } from '../errores-base-de-datos';
import { RolDeConexion } from '../verificacion-rol';
import { validarNombreSchemaTenant, validarUuid } from '../provisionamiento/schema-nombre';
import { resolverTlsPoolerSupabase } from '../../config/supabase-pooler';

type ErrorPg = Error & { code?: string; constraint?: string };

function reenviarErrorPg(error: unknown): never {
  const pg = error as ErrorPg;
  if (pg?.code) throw new ErrorDeBaseDeDatos(pg.message, pg.code, pg.constraint);
  throw error;
}

export class NeonDriver implements DbDriverAdministrador {
  readonly nombre = 'neon' as const;
  private poolRuntime?: Pool;
  private poolAdministrador?: Pool;

  constructor(
    private readonly databaseUrl?: string,
    private readonly databaseUrlUnpooled?: string,
    private readonly poolMax = 10,
  ) {}

  async iniciar(): Promise<void> {
    if (!this.databaseUrl) {
      throw new Error('DATABASE_URL es obligatoria para el driver Neon');
    }
    if (!this.poolRuntime) {
      this.poolRuntime = this.crearPool(this.databaseUrl);
    }
  }

  private crearPool(connectionString: string): Pool {
    // Pooler de Supabase: la cadena se entrega sin parámetros de query y la CA
    // pública pineada va en el objeto ssl — los parámetros de connectionString
    // pisarían ese objeto dentro de node-pg. Para cualquier otro host (Neon
    // incluido) la cadena y la configuración quedan exactamente como antes.
    const tlsPooler = resolverTlsPoolerSupabase(connectionString);
    const pool = new Pool({
      connectionString: tlsPooler ? tlsPooler.connectionString : connectionString,
      max: this.poolMax,
      connectionTimeoutMillis: 5000,
      idleTimeoutMillis: 10000,
      enableChannelBinding: true,
      ...(tlsPooler ? { ssl: tlsPooler.ssl } : {}),
    });
    pool.on('error', () => {
      console.error(
        JSON.stringify({ nivel: 'error', mensaje: 'Error en una conexión inactiva de Postgres' }),
      );
    });
    return pool;
  }

  private runtime(): Pool {
    if (!this.poolRuntime) throw new Error('El driver Neon no está iniciado');
    return this.poolRuntime;
  }

  private administrador(): Pool {
    if (!this.databaseUrlUnpooled) {
      throw new Error('DATABASE_URL_UNPOOLED es obligatoria para migraciones y operación');
    }
    if (!this.poolAdministrador) this.poolAdministrador = this.crearPool(this.databaseUrlUnpooled);
    return this.poolAdministrador;
  }

  private async configurarTransaccion(client: PoolClient, settings: SettingsTransaccion) {
    await client.query('BEGIN');
    await client.query('SET LOCAL ROLE app_user');
    await client.query(
      "select set_config('app.current_tenant_id',$1,true), set_config('app.current_user_id',$2,true), set_config('app.current_roles',$3,true), set_config('app.current_profesional_id',$4,true), set_config('app.ver_eliminados',$5,true), set_config('statement_timeout','5s',true)",
      [
        settings.tenantId ?? '',
        settings.userId ?? '',
        settings.roles.join(','),
        settings.profesionalId ?? '',
        settings.verEliminados ? 'on' : '',
      ],
    );
    // ADR 0020: el schema lo resuelve el servidor desde public.tenants, nunca el
    // cliente. Todo va con set_config(..., true): local a esta transacción.
    if (!settings.tenantId) {
      await client.query(
        "select set_config('app.current_tenant_schema','',true), set_config('search_path','app,public',true)",
      );
      return;
    }
    const filas = await client.query<{ schema_nombre: string | null }>(
      "select schema_nombre from public.tenants where id=$1 and eliminado_en is null and estado_provisionamiento='activo'",
      [settings.tenantId],
    );
    const schema = filas.rows[0]?.schema_nombre;
    if (!schema) throw new ErrorTenantSinSchema(settings.tenantId);
    const schemaNombre = validarNombreSchemaTenant(schema);
    await client.query(
      "select set_config('app.current_tenant_schema',$1,true), set_config('search_path',$2,true)",
      [schemaNombre, `${schemaNombre},app,public`],
    );
  }

  async consultarRolDeConexion(): Promise<RolDeConexion[]> {
    const client = await this.runtime().connect();
    try {
      const rows = await client.query<RolDeConexion>(
        `select r.rolsuper, r.rolbypassrls, session_user as rol_conexion,
           exists (
             select 1 from pg_roles ns
             where ns.rolname = 'neon_superuser'
               and pg_has_role(session_user, ns.oid, 'member')
           ) as es_neon_superuser
         from pg_roles r
         where r.rolname = session_user`,
      );
      return rows.rows;
    } catch (error) {
      reenviarErrorPg(error);
    } finally {
      client.release();
    }
  }

  async transaccion<T>(settings: SettingsTransaccion, fn: (trx: Trx) => Promise<T>): Promise<T> {
    const client = await this.runtime().connect();
    try {
      await this.configurarTransaccion(client, settings);
      const trx: Trx = {
        query: async <T = Record<string, unknown>>(sql: string, params: unknown[] = []) =>
          (await client.query(sql, params)).rows as T[],
      };
      const resultado = await fn(trx);
      await client.query('COMMIT');
      return resultado;
    } catch (error) {
      try {
        await client.query('ROLLBACK');
      } catch {
        // La conexión ya pudo haber quedado cerrada o abortada.
      }
      reenviarErrorPg(error);
    } finally {
      client.release();
    }
  }

  async consultarComoAdministrador<T = Record<string, unknown>>(
    sql: string,
    params: unknown[] = [],
  ): Promise<T[]> {
    try {
      return (await this.administrador().query(sql, params)).rows as T[];
    } catch (error) {
      reenviarErrorPg(error);
    }
  }

  async ejecutarMigracion(
    nombre: string,
    sql: string,
    destino: DestinoMigracion = { tipo: 'global' },
  ): Promise<void> {
    const client = await this.administrador().connect();
    try {
      await client.query('BEGIN');
      let tenant: { tenantId: string; schemaNombre: string } | null = null;
      if (destino.tipo === 'tenant') {
        tenant = {
          tenantId: validarUuid(destino.tenantId),
          schemaNombre: validarNombreSchemaTenant(destino.schemaNombre),
        };
        // Contexto de tenant para RLS FORCE y search_path al schema tenant.
        await client.query(
          "select set_config('app.current_tenant_id',$1,true), set_config('app.current_tenant_schema',$2,true), set_config('search_path',$3,true)",
          [tenant.tenantId, tenant.schemaNombre, `${tenant.schemaNombre},app,public`],
        );
      }
      await client.query(sql);
      if (tenant) {
        await client.query(
          'insert into app.migraciones_tenant(tenant_id,schema_nombre,nombre) values($1,$2,$3)',
          [tenant.tenantId, tenant.schemaNombre, nombre],
        );
      } else {
        await client.query('insert into app.migraciones_globales(nombre) values($1)', [nombre]);
      }
      await client.query('COMMIT');
    } catch (error) {
      try {
        await client.query('ROLLBACK');
      } catch {
        // La conexión ya pudo haber quedado cerrada o abortada.
      }
      reenviarErrorPg(error);
    } finally {
      client.release();
    }
  }

  async ejecutarComoAdministrador(sql: string): Promise<void> {
    try {
      await this.administrador().query(sql);
    } catch (error) {
      reenviarErrorPg(error);
    }
  }

  async cerrar(): Promise<void> {
    const runtime = this.poolRuntime;
    const administrador = this.poolAdministrador;
    this.poolRuntime = undefined;
    this.poolAdministrador = undefined;
    await Promise.all([runtime?.end(), administrador?.end()]);
  }
}
