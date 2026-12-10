// Verifica el contrato ADR 0020 de los helpers: provisión del schema tenant,
// configuración operativa en <schema>.configuracion, seed idempotente en el
// data plane y escritura del importador dentro del schema via search_path.
import { copyFile, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { ejecutarSeed } from '../../src/cli/seed';
import { ejecutarImportacion } from '../../src/cli/importador/importador';
import type { Resolucion } from '../../src/cli/importador/modelo';
import { nombreSchemaTenant } from '../../src/database/provisionamiento/schema-nombre';
import { PgliteDriver } from '../../src/database/drivers/pglite.driver';
import { TENANT_DEMO_B_SLUG, TENANT_DEMO_SLUG } from '../../src/modules/auth/drivers/usuarios-dev';
import { crearBaseDePrueba, insertarMembresia, insertarTenantFicticio } from './base-de-prueba';

const TENANT = {
  id: '90000000-0000-4000-8000-0000000000aa',
  slug: 'colegio-ejemplo',
  nombre: 'Colegio Ejemplo',
};

describe('helpers de prueba (ADR 0020)', () => {
  let driver: PgliteDriver;
  let cerrar: () => Promise<void>;

  beforeAll(async () => {
    ({ driver, cerrar } = await crearBaseDePrueba());
  }, 120000);

  afterAll(async () => {
    await cerrar();
  });

  it('crearBaseDePrueba aplica solo migraciones globales (control plane)', async () => {
    const tablas = await driver.consultarComoAdministrador<{ nombre: string }>(
      `select tablename as nombre from pg_tables where schemaname = 'public' order by 1`,
    );
    const nombres = tablas.map((t) => t.nombre);
    expect(nombres).toContain('tenants');
    expect(nombres).toContain('usuarios');
    expect(nombres).toContain('membresias');
    expect(nombres).toContain('auditoria_plataforma');
    expect(nombres).not.toContain('profesionales');
    expect(nombres).not.toContain('auditoria');
  });

  it('insertarTenantFicticio provisiona el schema y asegura la configuración tenant', async () => {
    await insertarTenantFicticio(driver, {
      ...TENANT,
      configuracion: { credencial: { urlVerificacionBase: 'http://localhost:3000/verificar' } },
    });
    const schema = nombreSchemaTenant(TENANT.id, TENANT.slug);
    const tenant = await driver.consultarComoAdministrador<{
      schema_nombre: string;
      estado_provisionamiento: string;
    }>('select schema_nombre, estado_provisionamiento from public.tenants where id = $1', [
      TENANT.id,
    ]);
    expect(tenant[0].schema_nombre).toBe(schema);
    expect(tenant[0].estado_provisionamiento).toBe('activo');

    const config = await driver.consultarComoAdministrador<{
      datos: { credencial: { urlVerificacionBase: string } };
    }>(`select datos from ${schema}.configuracion where tenant_id = $1`, [TENANT.id]);
    expect(config).toHaveLength(1);
    expect(config[0].datos.credencial.urlVerificacionBase).toBe('http://localhost:3000/verificar');
  });

  it('insertarMembresia escribe solo control plane', async () => {
    await insertarMembresia(driver, {
      tenantId: TENANT.id,
      userId: '20000000-0000-4000-8000-000000000001',
      rol: 'secretaria',
    });
    const filas = await driver.consultarComoAdministrador<{ rol: string }>(
      'select rol from public.membresias where tenant_id = $1',
      [TENANT.id],
    );
    expect(filas.map((f) => f.rol)).toContain('secretaria');
  });
});

describe('seed demo (ADR 0020)', () => {
  let driver: PgliteDriver;
  let cerrar: () => Promise<void>;

  beforeAll(async () => {
    ({ driver, cerrar } = await crearBaseDePrueba());
  }, 120000);

  afterAll(async () => {
    await cerrar();
  });

  async function conteosTenant(): Promise<Record<string, number>> {
    const schemas = await driver.consultarComoAdministrador<{ schema_nombre: string }>(
      `select schema_nombre from public.tenants where schema_nombre is not null order by 1`,
    );
    const resultado: Record<string, number> = {};
    for (const { schema_nombre: schema } of schemas) {
      for (const tabla of [
        'profesionales',
        'profesionales_datos_personales',
        'tipos_documento',
        'documentos',
        'credenciales',
        'formaciones',
        'contenidos',
        'configuracion',
      ]) {
        const filas = await driver.consultarComoAdministrador<{ n: string }>(
          `select count(*)::text as n from ${schema}.${tabla}`,
        );
        resultado[`${schema}.${tabla}`] = Number(filas[0].n);
      }
    }
    return resultado;
  }

  it('corre dos veces, escribe en los schemas tenant y deja conteos estables', async () => {
    await ejecutarSeed(driver);
    const primeros = await conteosTenant();
    await ejecutarSeed(driver);
    const segundos = await conteosTenant();
    expect(segundos).toEqual(primeros);

    const demo = nombreSchemaTenant('10000000-0000-4000-8000-000000000001', TENANT_DEMO_SLUG);
    const demoB = nombreSchemaTenant('10000000-0000-4000-8000-000000000002', TENANT_DEMO_B_SLUG);
    expect(primeros[`${demo}.profesionales`]).toBe(30);
    expect(primeros[`${demoB}.profesionales`]).toBe(5);
    expect(primeros[`${demo}.profesionales_datos_personales`]).toBe(30);
    expect(primeros[`${demo}.documentos`]).toBeGreaterThan(0);
    expect(primeros[`${demo}.credenciales`]).toBeGreaterThan(0);
    expect(primeros[`${demo}.formaciones`]).toBeGreaterThan(0);
    expect(primeros[`${demo}.contenidos`]).toBeGreaterThan(0);

    // La configuración operativa quedó en el schema tenant.
    const config = await driver.consultarComoAdministrador<{
      datos: { credencial: { urlVerificacionBase: string } };
    }>(`select datos from ${demo}.configuracion where tenant_id = $1`, [
      '10000000-0000-4000-8000-000000000001',
    ]);
    expect(config[0].datos.credencial.urlVerificacionBase).toBe('http://localhost:3000/verificar');

    // El índice público de ruteo quedó poblado como en la emisión real.
    const ruteo = await driver.consultarComoAdministrador<{ n: string }>(
      'select count(*)::text as n from public.ruteo_credenciales',
    );
    expect(Number(ruteo[0].n)).toBe(
      primeros[`${demo}.credenciales`]! + primeros[`${demoB}.credenciales`]!,
    );

    // Control plane sigue en public.
    const tenants = await driver.consultarComoAdministrador<{ n: string }>(
      'select count(*)::text as n from public.tenants',
    );
    expect(Number(tenants[0].n)).toBe(2);
  }, 120000);
});

describe('importador (ADR 0020)', () => {
  let driver: PgliteDriver;
  let cerrar: () => Promise<void>;
  let dir: string;
  const RAIZ = resolve(__dirname, '..', '..');
  const FIXTURES = join(RAIZ, 'test', 'importador', 'fixtures');

  beforeAll(async () => {
    ({ driver, cerrar } = await crearBaseDePrueba());
    await insertarTenantFicticio(driver, TENANT);
  }, 120000);

  afterAll(async () => {
    await cerrar();
  });

  it('aplicar escribe en el schema tenant vía search_path y audita ahí', async () => {
    dir = await mkdtemp(join(tmpdir(), 'importador-adr20-'));
    const fuente = join(dir, 'padron.csv');
    const mapeo = join(dir, 'mapeo.json');
    const resoluciones = join(dir, 'resoluciones.json');
    await copyFile(join(FIXTURES, 'padron-a.fixture.csv.txt'), fuente);
    await copyFile(join(FIXTURES, 'mapeo.fixture.json'), mapeo);

    const lineas: string[] = [];
    const simulacion = await ejecutarImportacion({
      driver,
      tenantSlug: TENANT.slug,
      fuentes: [{ nombre: 'padron-a', ruta: fuente }],
      rutaMapeo: mapeo,
      modo: 'simular',
      raizRepo: RAIZ,
      salida: (l) => lineas.push(l),
    });
    expect(simulacion.codigo).toBe(0);

    const completas: Record<string, Resolucion> = {};
    for (const c of simulacion.reporte?.conflictos ?? []) {
      completas[c.id] = c.tipo === 'matricula_repetida' ? { fila: 1 } : { fuente: 'padron-a' };
    }
    await writeFile(resoluciones, JSON.stringify({ resoluciones: completas }));
    const aplicada = await ejecutarImportacion({
      driver,
      tenantSlug: TENANT.slug,
      fuentes: [{ nombre: 'padron-a', ruta: fuente }],
      rutaMapeo: mapeo,
      modo: 'aplicar',
      rutaResoluciones: resoluciones,
      raizRepo: RAIZ,
      salida: (l) => lineas.push(l),
    });
    expect(aplicada.codigo).toBe(0);

    const schema = nombreSchemaTenant(TENANT.id, TENANT.slug);
    const profesionales = await driver.consultarComoAdministrador<{ n: string }>(
      `select count(*)::text as n from ${schema}.profesionales`,
    );
    expect(Number(profesionales[0].n)).toBeGreaterThan(0);

    // La auditoría de la importación quedó en el schema tenant, no en plataforma.
    const auditoria = await driver.consultarComoAdministrador<{ accion: string }>(
      `select accion from ${schema}.auditoria where accion = 'legajo.importar'`,
    );
    expect(auditoria).toHaveLength(1);
    const auditoriaPlataforma = await driver.consultarComoAdministrador<{ n: string }>(
      `select count(*)::text as n from public.auditoria_plataforma where accion = 'legajo.importar'`,
    );
    expect(Number(auditoriaPlataforma[0].n)).toBe(0);
  }, 120000);
});
