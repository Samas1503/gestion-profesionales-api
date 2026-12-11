// Línea de migraciones ADR 0020: la pista global queda en
// app.migraciones_globales y el fan-out por tenant en app.migraciones_tenant,
// con schema determinístico tenant_<slug_seguro>_<uuid12>, re-provisión idempotente y
// drift estructural nulo entre schemas provisionados.
import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PgliteDriver } from '../../src/database/drivers/pglite.driver';
import {
  aplicarMigracionesGlobales,
  CARPETA_MIGRACIONES_GLOBALES,
  CARPETA_MIGRACIONES_TENANT,
} from '../../src/database/migraciones/runner';
import {
  migrarTenantsProvisionados,
  provisionarTenantsPendientes,
  provisionarTenant,
} from '../../src/database/provisionamiento/provisionar-tenant';
import { nombreSchemaTenant } from '../../src/database/provisionamiento/schema-nombre';
import { crearBaseDePrueba } from '../helpers/base-de-prueba';

const TENANT_A = '10000000-0000-4000-8000-000000000051';
const TENANT_B = '10000000-0000-4000-8000-000000000052';
const SCHEMA_A = nombreSchemaTenant(TENANT_A, 'mig-a');
const SCHEMA_B = nombreSchemaTenant(TENANT_B, 'mig-b');

async function archivosSql(carpeta: string): Promise<string[]> {
  return (await readdir(carpeta)).filter((f) => f.endsWith('.sql')).sort();
}

async function crearTenantSinProvisionar(driver: PgliteDriver, id: string, slug: string) {
  await driver.ejecutarComoAdministrador(
    `insert into public.tenants(id,slug,nombre,tipo,zona_horaria)
     values('${id}','${slug}','Tenant ${slug}','colegio','America/Argentina/Jujuy')`,
  );
}

// Inventario estructural de un schema tenant: tablas, columnas con tipo y
// nulabilidad, y políticas RLS (nombre, comando y expresiones). Se normaliza
// el uuid del propio tenant: las políticas auditoria_*_definidor y los CHECK
// tenant_fijo_chk lo llevan literal por diseño (el template renderiza
// {{tenant_id}}); es la única diferencia intencional entre schemas y el CHECK
// se verifica aparte.
async function inventario(driver: PgliteDriver, tenantId: string) {
  const filasTenant = await driver.consultarComoAdministrador<{ schema_nombre: string }>(
    'select schema_nombre from public.tenants where id = $1',
    [tenantId],
  );
  const schema = filasTenant[0].schema_nombre;
  // El deparse de pg_policies califica las tablas referenciadas en los quals
  // con el nombre real del schema (que renderiza desde {{schema}}): al igual
  // que el uuid, el nombre propio del schema también se normaliza.
  const normalizar = (texto: string) =>
    texto.replaceAll(schema, '{{schema}}').replaceAll(tenantId, '{{tenant_id}}');
  const tablas = await driver.consultarComoAdministrador<{ table_name: string }>(
    'select table_name from information_schema.tables where table_schema=$1 order by table_name',
    [schema],
  );
  const columnas = await driver.consultarComoAdministrador<{ c: string }>(
    `select table_name||'.'||column_name||':'||udt_name||':'||is_nullable as c
     from information_schema.columns where table_schema=$1 order by 1`,
    [schema],
  );
  const politicas = await driver.consultarComoAdministrador<{ p: string }>(
    `select tablename||'.'||policyname||':'||cmd||':'||coalesce(qual,'')||'=>'||coalesce(with_check,'') as p
     from pg_policies where schemaname=$1 order by 1`,
    [schema],
  );
  return {
    tablas: tablas.map((r) => normalizar(r.table_name)),
    columnas: columnas.map((r) => normalizar(r.c)),
    politicas: politicas.map((r) => normalizar(r.p)),
  };
}

describe('migraciones ADR 0020', () => {
  let driver: PgliteDriver;
  let cerrar: () => Promise<void>;

  beforeAll(async () => {
    ({ driver, cerrar } = await crearBaseDePrueba());
  }, 120000);
  afterAll(async () => {
    await cerrar();
  });

  it('la pista global queda registrada completa y es idempotente', async () => {
    const esperadas = await archivosSql(CARPETA_MIGRACIONES_GLOBALES);
    expect(esperadas.length).toBeGreaterThan(0);
    const filas = await driver.consultarComoAdministrador<{ nombre: string }>(
      'select nombre from app.migraciones_globales order by nombre',
    );
    expect(filas.map((f) => f.nombre)).toEqual(esperadas);
    // Sin tenant provisionado todavía, la pista tenant arranca vacía.
    const tenant = await driver.consultarComoAdministrador<{ n: string }>(
      'select count(*)::text as n from app.migraciones_tenant',
    );
    expect(Number(tenant[0].n)).toBe(0);
    // Re-correr la pista global no reaplica nada.
    expect(await aplicarMigracionesGlobales(driver)).toEqual([]);
  });

  it('provisiona dos tenants con fan-out registrado, determinístico e idempotente', async () => {
    const esperadas = await archivosSql(CARPETA_MIGRACIONES_TENANT);
    expect(esperadas.length).toBeGreaterThan(0);
    await crearTenantSinProvisionar(driver, TENANT_A, 'mig-a');
    await crearTenantSinProvisionar(driver, TENANT_B, 'mig-b');

    const resA = await provisionarTenant(driver, TENANT_A);
    const resB = await provisionarTenant(driver, TENANT_B);
    expect(resA).toEqual({
      tenantId: TENANT_A,
      schemaNombre: SCHEMA_A,
      migracionesAplicadas: esperadas,
    });
    expect(resB).toEqual({
      tenantId: TENANT_B,
      schemaNombre: SCHEMA_B,
      migracionesAplicadas: esperadas,
    });

    // El registro del fan-out refleja cada archivo por tenant y schema.
    const filas = await driver.consultarComoAdministrador<{
      tenant_id: string;
      schema_nombre: string;
      nombre: string;
    }>(
      'select tenant_id, schema_nombre, nombre from app.migraciones_tenant order by tenant_id, nombre',
    );
    for (const [tenantId, schema] of [
      [TENANT_A, SCHEMA_A],
      [TENANT_B, SCHEMA_B],
    ] as const) {
      const delTenant = filas.filter((f) => f.tenant_id === tenantId);
      expect(delTenant.map((f) => f.nombre)).toEqual(esperadas);
      expect(delTenant.every((f) => f.schema_nombre === schema)).toBe(true);
    }

    // El control plane queda activo con el schema determinístico.
    const tenants = await driver.consultarComoAdministrador<{
      id: string;
      schema_nombre: string;
      estado_provisionamiento: string;
    }>('select id, schema_nombre, estado_provisionamiento from public.tenants order by id');
    expect(tenants).toEqual([
      { id: TENANT_A, schema_nombre: SCHEMA_A, estado_provisionamiento: 'activo' },
      { id: TENANT_B, schema_nombre: SCHEMA_B, estado_provisionamiento: 'activo' },
    ]);

    // Re-provisionar no reaplica nada (idempotente) y el fan-out masivo de
    // tenants activos queda en cero pendientes.
    const repetido = await provisionarTenant(driver, TENANT_A);
    expect(repetido.migracionesAplicadas).toEqual([]);
    const masivo = await migrarTenantsProvisionados(driver);
    expect(masivo.fallidos).toEqual([]);
    expect(masivo.procesados.map((p) => p.tenantId).sort()).toEqual([TENANT_A, TENANT_B].sort());
    for (const procesado of masivo.procesados) {
      expect(procesado.migracionesAplicadas).toEqual([]);
    }
  }, 120000);

  it('el fan-out migra tenants suspendidos sin reactivarlos', async () => {
    await driver.ejecutarComoAdministrador(
      `update public.tenants set estado_provisionamiento='suspendido' where id='${TENANT_B}'`,
    );
    const carpeta = await mkdtemp(join(tmpdir(), 'migracion-fanout-'));
    const nombre = '20261210124000_prueba_fanout.sql';
    try {
      await writeFile(
        join(carpeta, nombre),
        'create table if not exists "{{schema}}".prueba_fanout(id int primary key);\n',
      );
      const resultado = await migrarTenantsProvisionados(driver, carpeta);
      expect(resultado.fallidos).toEqual([]);
      expect(resultado.procesados.map((p) => p.tenantId).sort()).toEqual(
        [TENANT_A, TENANT_B].sort(),
      );
      for (const procesado of resultado.procesados) {
        expect(procesado.migracionesAplicadas).toEqual([nombre]);
      }
      for (const schema of [SCHEMA_A, SCHEMA_B]) {
        const tabla = await driver.consultarComoAdministrador<{ existe: string | null }>(
          'select to_regclass($1) as existe',
          [`${schema}.prueba_fanout`],
        );
        expect(tabla[0].existe).toBe(`${schema}.prueba_fanout`);
      }
      const estados = await driver.consultarComoAdministrador<{
        id: string;
        estado_provisionamiento: string;
      }>(
        'select id, estado_provisionamiento from public.tenants where id = any($1::uuid[]) order by id',
        [[TENANT_A, TENANT_B]],
      );
      expect(estados).toEqual([
        { id: TENANT_A, estado_provisionamiento: 'activo' },
        { id: TENANT_B, estado_provisionamiento: 'suspendido' },
      ]);
      // La provisión inicial/reintento no toma suspendidos: solo el fan-out de
      // migraciones los mantiene estructuralmente al día.
      const pendientes = await provisionarTenantsPendientes(driver, carpeta);
      expect(pendientes.procesados).toEqual([]);
      expect(pendientes.fallidos).toEqual([]);
    } finally {
      await rm(carpeta, { recursive: true, force: true });
    }
  }, 120000);

  it('una migración tenant fallida no desactiva tenants sanos ni suspendidos', async () => {
    const carpeta = await mkdtemp(join(tmpdir(), 'migracion-fallida-'));
    const nombre = '20261210125000_falla_controlada.sql';
    const tenantC = '10000000-0000-4000-8000-000000000053';
    try {
      await writeFile(join(carpeta, nombre), 'select * from tabla_inexistente_controlada;\n');
      const resultado = await migrarTenantsProvisionados(driver, carpeta);
      expect(resultado.procesados).toEqual([]);
      expect(resultado.fallidos.map((f) => f.tenantId).sort()).toEqual([TENANT_A, TENANT_B].sort());
      const estados = await driver.consultarComoAdministrador<{
        id: string;
        estado_provisionamiento: string;
      }>(
        'select id, estado_provisionamiento from public.tenants where id = any($1::uuid[]) order by id',
        [[TENANT_A, TENANT_B]],
      );
      expect(estados).toEqual([
        { id: TENANT_A, estado_provisionamiento: 'activo' },
        { id: TENANT_B, estado_provisionamiento: 'suspendido' },
      ]);

      // En cambio, una provisión inicial fallida sí queda en
      // error_provisionamiento: todavía no hay una versión sana que servir.
      await crearTenantSinProvisionar(driver, tenantC, 'mig-c');
      await expect(provisionarTenant(driver, tenantC, carpeta)).rejects.toThrow();
      const estadoC = await driver.consultarComoAdministrador<{ estado_provisionamiento: string }>(
        'select estado_provisionamiento from public.tenants where id=$1',
        [tenantC],
      );
      expect(estadoC[0].estado_provisionamiento).toBe('error_provisionamiento');
    } finally {
      await rm(carpeta, { recursive: true, force: true });
    }
  }, 120000);

  it('los schemas provisionados no tienen drift estructural', async () => {
    const inventarioA = await inventario(driver, TENANT_A);
    const inventarioB = await inventario(driver, TENANT_B);
    expect(inventarioA.tablas.length).toBeGreaterThan(0);
    expect(inventarioA).toEqual(inventarioB);

    // La única diferencia intencional: el CHECK de tenant fijo lleva el uuid
    // literal de cada tenant renderizado desde el template.
    for (const [schema, tenantId] of [
      [SCHEMA_A, TENANT_A],
      [SCHEMA_B, TENANT_B],
    ] as const) {
      const filas = await driver.consultarComoAdministrador<{ def: string }>(
        `select pg_get_constraintdef(oid) as def from pg_constraint
         where conrelid = '${schema}.profesionales'::regclass
           and conname = 'profesionales_tenant_fijo_chk'`,
      );
      expect(filas).toHaveLength(1);
      expect(filas[0].def).toContain(tenantId);
    }
  });

  it('los nombres legibles acotan el slug e impiden cambiarlo una vez provisionado', async () => {
    expect(SCHEMA_A).toBe('tenant_mig_a_000000000051');
    expect(SCHEMA_B).toBe('tenant_mig_b_000000000052');

    await expect(
      driver.ejecutarComoAdministrador(
        `insert into public.tenants(id,slug,nombre,tipo,zona_horaria)
         values('10000000-0000-4000-8000-000000000054','aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa','Tenant largo','colegio','America/Argentina/Jujuy')`,
      ),
    ).rejects.toThrow(/tenants_slug_longitud_chk|23514/);

    await expect(
      driver.ejecutarComoAdministrador(
        `update public.tenants set slug = 'mig-a-renombrado' where id = '${TENANT_A}'`,
      ),
    ).rejects.toThrow(/slug.*provisionado|23514/);

    const actual = await driver.consultarComoAdministrador<{ slug: string }>(
      'select slug from public.tenants where id = $1',
      [TENANT_A],
    );
    expect(actual[0].slug).toBe('mig-a');
  });
});
