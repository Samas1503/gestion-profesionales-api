import { Pool } from 'pg';
import { NeonDriver } from '../../src/database/drivers/neon.driver';
import { verificarRolSeguro } from '../../src/database/verificacion-rol';
import { DbDriver, SettingsTransaccion, Trx } from '../../src/database/db-driver';
import { nombreSchemaTenant } from '../../src/database/provisionamiento/schema-nombre';
import { CA_POOLER_SUPABASE, resolverTlsPoolerSupabase } from '../../src/config/supabase-pooler';

jest.mock('pg', () => ({ Pool: jest.fn() }));

const PoolMock = Pool as unknown as jest.Mock;

type ClienteFalso = {
  query: jest.Mock;
  release: jest.Mock;
};

function armarPool() {
  const client: ClienteFalso = {
    query: jest.fn().mockResolvedValue({ rows: [] }),
    release: jest.fn(),
  };
  const pool = {
    connect: jest.fn().mockResolvedValue(client),
    query: jest.fn().mockResolvedValue({ rows: [] }),
    end: jest.fn().mockResolvedValue(undefined),
    on: jest.fn(),
  };
  PoolMock.mockImplementationOnce(() => pool);
  return { pool, client };
}

// El driver resuelve el schema del tenant en public.tenants antes de fijar el
// search_path (ADR 0020): el mock contesta la consulta de schema_nombre.
function mockResolucionSchema(client: ClienteFalso, schemaNombre: string | null) {
  client.query.mockImplementation(async (sql: string) => {
    if (sql.includes('schema_nombre from public.tenants')) {
      return { rows: schemaNombre ? [{ schema_nombre: schemaNombre }] : [] };
    }
    return { rows: [] };
  });
}

const TENANT_ID = '10000000-0000-4000-8000-000000000041';
const SCHEMA_TENANT = nombreSchemaTenant(TENANT_ID, 'tenant-neon');

const SETTINGS: SettingsTransaccion = {
  tenantId: TENANT_ID,
  userId: 'user-1',
  roles: ['secretaria'],
  profesionalId: 'profesional-1',
};

const SETTINGS_SIN_TENANT: SettingsTransaccion = {
  tenantId: null,
  userId: 'user-1',
  roles: [],
  profesionalId: null,
};

describe('NeonDriver', () => {
  beforeEach(() => {
    PoolMock.mockReset();
  });

  it('exige DATABASE_URL al iniciar', async () => {
    await expect(new NeonDriver().iniciar()).rejects.toThrow(/DATABASE_URL/);
    expect(PoolMock).not.toHaveBeenCalled();
  });

  it('abre transacción, fija rol, resuelve schema y commitea', async () => {
    const { pool, client } = armarPool();
    const driver = new NeonDriver(
      'postgresql://app_user@host/db?sslmode=verify-full',
      'postgresql://owner@host/db?sslmode=verify-full',
      3,
    );
    await driver.iniciar();
    expect(PoolMock).toHaveBeenCalledWith(
      expect.objectContaining({
        connectionString: 'postgresql://app_user@host/db?sslmode=verify-full',
        max: 3,
        enableChannelBinding: true,
      }),
    );
    mockResolucionSchema(client, SCHEMA_TENANT);

    const resultado = await driver.transaccion(SETTINGS, async (trx) => {
      await trx.query('select 1');
      return 'ok';
    });

    expect(resultado).toBe('ok');
    expect(pool.connect).toHaveBeenCalledTimes(1);
    expect(client.query.mock.calls[0][0]).toBe('BEGIN');
    expect(client.query.mock.calls[1][0]).toBe('SET LOCAL ROLE app_user');
    expect(client.query.mock.calls[2][0]).toContain("set_config('app.current_tenant_id'");
    expect(client.query.mock.calls[2][0]).toContain("set_config('statement_timeout','5s',true)");
    expect(client.query.mock.calls[2][1]).toEqual([
      TENANT_ID,
      'user-1',
      'secretaria',
      'profesional-1',
      '',
    ]);
    // ADR 0020: el schema sale de public.tenants, nunca del cliente.
    expect(client.query.mock.calls[3][0]).toContain('schema_nombre from public.tenants');
    expect(client.query.mock.calls[3][1]).toEqual([TENANT_ID]);
    expect(client.query.mock.calls[4][0]).toContain("set_config('app.current_tenant_schema'");
    expect(client.query.mock.calls[4][0]).toContain("set_config('search_path'");
    expect(client.query.mock.calls[4][1]).toEqual([SCHEMA_TENANT, `${SCHEMA_TENANT},app,public`]);
    expect(client.query.mock.calls[5][0]).toBe('select 1');
    expect(client.query.mock.calls[6][0]).toBe('COMMIT');
    expect(client.release).toHaveBeenCalledTimes(1);
  });

  it('con host del pooler de Supabase entrega la cadena sin query y la CA pineada en ssl', async () => {
    const { pool } = armarPool();
    const driver = new NeonDriver(
      'postgresql://app_user.proy@aws-0-sa-east-1.pooler.supabase.com:6543/postgres?sslmode=verify-full',
      undefined,
      3,
    );
    await driver.iniciar();
    expect(pool).toBeDefined();
    expect(PoolMock).toHaveBeenCalledWith(
      expect.objectContaining({
        connectionString:
          'postgresql://app_user.proy@aws-0-sa-east-1.pooler.supabase.com:6543/postgres',
        enableChannelBinding: true,
      }),
    );
    const ssl = PoolMock.mock.calls[0][0].ssl;
    expect(ssl).toBeDefined();
    expect(ssl.rejectUnauthorized).toBe(true);
    expect(ssl.ca).toBe(CA_POOLER_SUPABASE);
    expect(ssl.ca).toContain('BEGIN CERTIFICATE');
    // la validación de hostname es la estándar de TLS: jamás se deshabilita
    expect(ssl.checkServerIdentity).toBeUndefined();
    // la contraseña viaja en la cadena, no en el objeto ssl
    expect(JSON.stringify(ssl)).not.toContain('sslmode');
  });

  it('con host de Neon la cadena pasa intacta y no hay objeto ssl pineado', async () => {
    armarPool();
    const driver = new NeonDriver(
      'postgresql://app_user@ep-x.us-east-2.aws.neon.tech/db?sslmode=verify-full&channel_binding=require',
      undefined,
      3,
    );
    await driver.iniciar();
    expect(PoolMock).toHaveBeenCalledWith(
      expect.objectContaining({
        connectionString:
          'postgresql://app_user@ep-x.us-east-2.aws.neon.tech/db?sslmode=verify-full&channel_binding=require',
      }),
    );
    expect(PoolMock.mock.calls[0][0].ssl).toBeUndefined();
  });

  it('el pool administrador aplica la misma normalización para el pooler', async () => {
    armarPool();
    armarPool();
    const driver = new NeonDriver(
      'postgresql://app_user.proy@aws-0-sa-east-1.pooler.supabase.com:6543/postgres?sslmode=verify-full',
      'postgresql://owner.proy@aws-0-sa-east-1.pooler.supabase.com:5432/postgres?sslmode=verify-full',
      3,
    );
    await driver.iniciar();
    await driver.ejecutarMigracion('001_prueba.sql', 'create table ejemplo(id int)');

    expect(PoolMock).toHaveBeenCalledTimes(2);
    const configuracionAdmin = PoolMock.mock.calls[1][0];
    expect(configuracionAdmin.connectionString).toBe(
      'postgresql://owner.proy@aws-0-sa-east-1.pooler.supabase.com:5432/postgres',
    );
    expect(configuracionAdmin.connectionString).not.toContain('sslmode');
    expect(configuracionAdmin.ssl.ca).toBe(CA_POOLER_SUPABASE);
    expect(configuracionAdmin.ssl.rejectUnauthorized).toBe(true);
  });

  describe('resolverTlsPoolerSupabase', () => {
    it('devuelve null para hosts ajenos al pooler', () => {
      expect(
        resolverTlsPoolerSupabase('postgresql://u@ep-x.aws.neon.tech/db?sslmode=verify-full'),
      ).toBeNull();
      expect(
        resolverTlsPoolerSupabase(
          'postgresql://u@evil.aws-0-x.pooler.supabase.com/db?sslmode=verify-full',
        ),
      ).toBeNull();
      expect(
        resolverTlsPoolerSupabase(
          'postgresql://u@aws-0-x.pooler.supabase.com.evil.invalid/db?sslmode=verify-full',
        ),
      ).toBeNull();
      expect(resolverTlsPoolerSupabase('no-es-url')).toBeNull();
    });

    it('quita todos los parámetros de query y preserva credenciales con caracteres especiales', () => {
      // La URL con contraseña se arma por partes: las credenciales literales,
      // aun ficticias, no se incrustan en el repositorio.
      const claveCodificada = 'p%40ss%2Fword';
      const host = 'aws-1-us-east-1.pooler.supabase.com';
      const base = `postgresql://u:${claveCodificada}@${host}:5432/postgres`;
      const tls = resolverTlsPoolerSupabase(`${base}?sslmode=verify-full&application_name=x`);
      expect(tls).not.toBeNull();
      expect(tls!.connectionString).toBe(base);
      expect(tls!.connectionString).not.toContain('application_name');
      expect(tls!.ssl.ca).toBe(CA_POOLER_SUPABASE);
    });
  });

  it('sin tenant fija search_path app,public sin consultar el schema', async () => {
    const { client } = armarPool();
    const driver = new NeonDriver('postgresql://app_user@host/db?sslmode=verify-full');
    await driver.iniciar();
    mockResolucionSchema(client, SCHEMA_TENANT);

    await driver.transaccion(SETTINGS_SIN_TENANT, async (trx) => {
      await trx.query('select 1');
    });

    const llamadas = client.query.mock.calls.map((partes) => partes[0]);
    expect(llamadas[0]).toBe('BEGIN');
    expect(llamadas[1]).toBe('SET LOCAL ROLE app_user');
    expect(llamadas[2]).toContain("set_config('app.current_tenant_id'");
    expect(llamadas.some((sql) => sql.includes('schema_nombre from public.tenants'))).toBe(false);
    expect(llamadas[3]).toContain("set_config('app.current_tenant_schema','',true)");
    expect(llamadas[3]).toContain("set_config('search_path','app,public',true)");
    expect(llamadas[4]).toBe('select 1');
    expect(llamadas[5]).toBe('COMMIT');
    expect(client.release).toHaveBeenCalledTimes(1);
  });

  it('un tenant sin schema activo aborta con ErrorTenantSinSchema y revierte', async () => {
    const { client } = armarPool();
    const driver = new NeonDriver('postgresql://app_user@host/db?sslmode=verify-full');
    await driver.iniciar();
    mockResolucionSchema(client, null);

    await expect(
      driver.transaccion(SETTINGS, async (trx) => {
        await trx.query('select 1');
      }),
    ).rejects.toMatchObject({ name: 'ErrorTenantSinSchema' });
    const llamadas = client.query.mock.calls.map((partes) => partes[0]);
    expect(llamadas.at(-1)).toBe('ROLLBACK');
    expect(client.release).toHaveBeenCalledTimes(1);
  });

  it('revierte y traduce errores de Postgres con constraint', async () => {
    const { client } = armarPool();
    const driver = new NeonDriver('postgresql://app_user@host/db?sslmode=verify-full');
    await driver.iniciar();
    client.query.mockImplementation(async (sql: string) => {
      if (sql.includes('schema_nombre from public.tenants')) {
        return { rows: [{ schema_nombre: SCHEMA_TENANT }] };
      }
      if (sql === 'insert falla') {
        throw Object.assign(new Error('duplicate key'), {
          code: '23505',
          constraint: 'profesionales_matricula_vigente',
        });
      }
      return { rows: [] };
    });

    await expect(
      driver.transaccion(SETTINGS, async (trx) => {
        await trx.query('insert falla');
      }),
    ).rejects.toMatchObject({
      codigo: '23505',
      restriccion: 'profesionales_matricula_vigente',
    });
    expect(client.query.mock.calls.at(-1)[0]).toBe('ROLLBACK');
    expect(client.release).toHaveBeenCalledTimes(1);
  });

  it('consulta el rol de conexión por session_user antes de cualquier SET ROLE', async () => {
    const { client } = armarPool();
    const driver = new NeonDriver('postgresql://app_user@host/db?sslmode=verify-full');
    await driver.iniciar();

    await driver.consultarRolDeConexion();

    expect(client.query).toHaveBeenCalledTimes(1);
    expect(client.query.mock.calls[0][0]).toContain('session_user as rol_conexion');
    expect(client.query.mock.calls[0][0]).not.toContain('SET LOCAL ROLE');
    expect(client.release).toHaveBeenCalledTimes(1);
  });

  it('corre una migración global en la conexión administradora y registra el nombre', async () => {
    armarPool();
    const admin = armarPool();
    const driver = new NeonDriver(
      'postgresql://app_user@host/db?sslmode=verify-full',
      'postgresql://owner@host/db?sslmode=verify-full',
    );
    await driver.iniciar();
    await driver.ejecutarMigracion('001_prueba.sql', 'create table ejemplo(id int)');

    const llamadas = admin.client.query.mock.calls.map((partes) => partes[0]);
    expect(llamadas).toEqual([
      'BEGIN',
      'create table ejemplo(id int)',
      'insert into app.migraciones_globales(nombre) values($1)',
      'COMMIT',
    ]);
    expect(admin.client.query.mock.calls[2][1]).toEqual(['001_prueba.sql']);
    expect(admin.client.release).toHaveBeenCalledTimes(1);
  });

  it('una migración tenant fija el contexto del schema y registra en migraciones_tenant', async () => {
    armarPool();
    const admin = armarPool();
    const driver = new NeonDriver(
      'postgresql://app_user@host/db?sslmode=verify-full',
      'postgresql://owner@host/db?sslmode=verify-full',
    );
    await driver.iniciar();
    await driver.ejecutarMigracion('tenant_001.sql', 'create table ejemplo(id int)', {
      tipo: 'tenant',
      tenantId: TENANT_ID,
      schemaNombre: SCHEMA_TENANT,
    });

    const llamadas = admin.client.query.mock.calls;
    expect(llamadas[0][0]).toBe('BEGIN');
    expect(llamadas[1][0]).toContain("set_config('app.current_tenant_id'");
    expect(llamadas[1][0]).toContain("set_config('app.current_tenant_schema'");
    expect(llamadas[1][0]).toContain("set_config('search_path'");
    expect(llamadas[1][1]).toEqual([TENANT_ID, SCHEMA_TENANT, `${SCHEMA_TENANT},app,public`]);
    expect(llamadas[2][0]).toBe('create table ejemplo(id int)');
    expect(llamadas[3][0]).toBe(
      'insert into app.migraciones_tenant(tenant_id,schema_nombre,nombre) values($1,$2,$3)',
    );
    expect(llamadas[3][1]).toEqual([TENANT_ID, SCHEMA_TENANT, 'tenant_001.sql']);
    expect(llamadas[4][0]).toBe('COMMIT');
    expect(admin.client.release).toHaveBeenCalledTimes(1);
  });
});

function driverConRol(rol: Record<string, unknown>): DbDriver {
  return {
    nombre: 'neon',
    iniciar: jest.fn(),
    ejecutarComoAdministrador: jest.fn(),
    cerrar: jest.fn(),
    transaccion: async <T>(_settings: SettingsTransaccion, fn: (trx: Trx) => Promise<T>) =>
      fn({ query: async <T = Record<string, unknown>>() => [rol] as T[] }),
  };
}

function driverConRolDirecto(rol: Record<string, unknown> | null): DbDriver {
  return {
    ...driverConRol({}),
    consultarRolDeConexion: async () => (rol ? [rol] : []),
  } as DbDriver;
}

describe('verificarRolSeguro', () => {
  const rolSeguro = {
    rolsuper: false,
    rolbypassrls: false,
    current_user: 'app_user',
    es_neon_superuser: false,
  };

  it('acepta app_user sin privilegios ni neon_superuser', async () => {
    await expect(verificarRolSeguro(driverConRol(rolSeguro), true)).resolves.toBeUndefined();
  });

  it('falla cerrado si no puede leer el rol', async () => {
    await expect(verificarRolSeguro(driverConRolDirecto(null))).rejects.toThrow(
      /No se pudo verificar/,
    );
  });

  it.each([
    ['superuser', { ...rolSeguro, rolsuper: true }, /superuser/],
    ['bypassrls', { ...rolSeguro, rolbypassrls: true }, /BYPASSRLS/],
    ['neon_superuser', { ...rolSeguro, es_neon_superuser: true }, /neon_superuser/],
  ])('rechaza %s', async (_nombre, rol, mensaje) => {
    await expect(verificarRolSeguro(driverConRol(rol))).rejects.toThrow(mensaje);
  });

  it('en producción exige current_user app_user', async () => {
    await expect(
      verificarRolSeguro(driverConRol({ ...rolSeguro, current_user: 'owner' }), true),
    ).rejects.toThrow(/app_user/);
  });

  it('si el driver expone el rol de conexión, valida session_user y no el rol de la transacción', async () => {
    await expect(
      verificarRolSeguro(
        driverConRolDirecto({
          rolsuper: false,
          rolbypassrls: false,
          rol_conexion: 'owner',
          es_neon_superuser: false,
        }),
        true,
      ),
    ).rejects.toThrow(/app_user/);
    await expect(
      verificarRolSeguro(
        driverConRolDirecto({
          rolsuper: false,
          rolbypassrls: false,
          rol_conexion: 'app_user',
          es_neon_superuser: false,
        }),
        true,
      ),
    ).resolves.toBeUndefined();
  });
});
