// El seed corre dos veces sin error y deja los conteos estables (idempotente).
// ADR 0020: el control plane queda en public.* y los datos de negocio en el
// schema tenant_<slug_seguro>_<uuid12> de cada institución; el índice público de ruteo
// (hash del token -> tenant) se siembra junto a cada credencial.
import { PgliteDriver } from '../../src/database/drivers/pglite.driver';
import { nombreSchemaTenant } from '../../src/database/provisionamiento/schema-nombre';
import { crearBaseDePrueba } from '../helpers/base-de-prueba';
import { ejecutarSeed } from '../../src/cli/seed';
import {
  TENANT_DEMO_B_ID,
  TENANT_DEMO_B_SLUG,
  TENANT_DEMO_ID,
  TENANT_DEMO_SLUG,
} from '../../src/modules/auth/drivers/usuarios-dev';

const SCHEMA_DEMO = nombreSchemaTenant(TENANT_DEMO_ID, TENANT_DEMO_SLUG);
const SCHEMA_DEMO_B = nombreSchemaTenant(TENANT_DEMO_B_ID, TENANT_DEMO_B_SLUG);

const TABLAS_CONTROL_PLANE = [
  'tenants',
  'usuarios',
  'usuario_institucion',
  'membresias',
  'roles_plataforma',
  'ruteo_credenciales',
];

const TABLAS_TENANT = [
  'configuracion',
  'profesionales',
  'profesionales_datos_personales',
  'tipos_documento',
  'documentos',
  'credenciales',
  'formaciones',
  'contenidos',
];

async function conteos(driver: PgliteDriver): Promise<Record<string, number>> {
  const resultado: Record<string, number> = {};
  for (const tabla of TABLAS_CONTROL_PLANE) {
    const filas = await driver.consultarComoAdministrador<{ n: string }>(
      `select count(*)::text as n from public.${tabla}`,
    );
    resultado[`public.${tabla}`] = Number(filas[0].n);
  }
  for (const schema of [SCHEMA_DEMO, SCHEMA_DEMO_B]) {
    for (const tabla of TABLAS_TENANT) {
      const filas = await driver.consultarComoAdministrador<{ n: string }>(
        `select count(*)::text as n from ${schema}.${tabla}`,
      );
      resultado[`${schema}.${tabla}`] = Number(filas[0].n);
    }
  }
  return resultado;
}

describe('seed de desarrollo', () => {
  let driver: PgliteDriver;
  let cerrar: () => Promise<void>;

  beforeAll(async () => {
    ({ driver, cerrar } = await crearBaseDePrueba());
  }, 120000);
  afterAll(async () => {
    await cerrar();
  });

  it('corre dos veces sin error y deja los conteos estables', async () => {
    await ejecutarSeed(driver);
    const primeros = await conteos(driver);
    await ejecutarSeed(driver);
    const segundos = await conteos(driver);
    expect(segundos).toEqual(primeros);

    // Control plane (public.*).
    expect(primeros['public.tenants']).toBe(2);
    expect(primeros['public.usuarios']).toBeGreaterThanOrEqual(16);
    expect(primeros['public.usuario_institucion']).toBeGreaterThanOrEqual(15);
    expect(primeros['public.membresias']).toBeGreaterThanOrEqual(15);
    expect(primeros['public.roles_plataforma']).toBe(1);

    // Data plane: cada tenant en su schema.
    expect(primeros[`${SCHEMA_DEMO}.profesionales`]).toBe(30);
    expect(primeros[`${SCHEMA_DEMO_B}.profesionales`]).toBe(5);
    expect(primeros[`${SCHEMA_DEMO}.profesionales_datos_personales`]).toBe(30);
    expect(primeros[`${SCHEMA_DEMO_B}.profesionales_datos_personales`]).toBe(5);
    expect(primeros[`${SCHEMA_DEMO}.documentos`]).toBeGreaterThan(0);
    expect(primeros[`${SCHEMA_DEMO}.credenciales`]).toBeGreaterThan(0);
    expect(primeros[`${SCHEMA_DEMO}.formaciones`]).toBeGreaterThan(0);
    expect(primeros[`${SCHEMA_DEMO}.contenidos`]).toBeGreaterThan(0);
    expect(primeros[`${SCHEMA_DEMO_B}.contenidos`]).toBeGreaterThan(0);

    // El índice opaco de ruteo cubre cada credencial sembrada (hash -> tenant).
    expect(primeros['public.ruteo_credenciales']).toBe(
      primeros[`${SCHEMA_DEMO}.credenciales`]! + primeros[`${SCHEMA_DEMO_B}.credenciales`]!,
    );
  }, 120000);

  it('los tenants demo quedan activos y con el schema determinístico', async () => {
    const filas = await driver.consultarComoAdministrador<{
      id: string;
      schema_nombre: string;
      estado_provisionamiento: string;
    }>('select id, schema_nombre, estado_provisionamiento from public.tenants order by id');
    expect(filas).toEqual([
      {
        id: TENANT_DEMO_ID,
        schema_nombre: SCHEMA_DEMO,
        estado_provisionamiento: 'activo',
      },
      {
        id: TENANT_DEMO_B_ID,
        schema_nombre: SCHEMA_DEMO_B,
        estado_provisionamiento: 'activo',
      },
    ]);
  });

  it('MP-0001 del tenant demo queda vinculado al usuario dev profesional', async () => {
    const filas = await driver.consultarComoAdministrador<{ user_id: string }>(
      `select user_id from ${SCHEMA_DEMO}.profesionales where tenant_id = $1 and matricula = 'MP-0001'`,
      [TENANT_DEMO_ID],
    );
    expect(filas).toHaveLength(1);
    expect(filas[0].user_id).toBe('20000000-0000-4000-8000-000000000005');
  });

  it('los usuarios dev validados resuelven membresías efectivas', async () => {
    const filas = await driver.consultarComoAdministrador<{ rol: string; tenant_id: string }>(
      'select * from app.membresias_de_usuario($1)',
      ['20000000-0000-4000-8000-000000000002'],
    );
    expect(filas.map((f) => f.rol)).toContain('secretaria');
    const multi = await driver.consultarComoAdministrador<{ tenant_id: string }>(
      'select * from app.membresias_de_usuario($1)',
      ['20000000-0000-4000-8000-000000000008'],
    );
    expect(new Set(multi.map((m) => m.tenant_id))).toEqual(
      new Set([TENANT_DEMO_ID, TENANT_DEMO_B_ID]),
    );
  });

  it('pendiente-validacion no resuelve membresías efectivas', async () => {
    const filas = await driver.consultarComoAdministrador<Record<string, unknown>>(
      'select * from app.membresias_de_usuario($1)',
      ['20000000-0000-4000-8000-000000000016'],
    );
    expect(filas).toHaveLength(0);
  });

  it('el tenant demo apunta la verificación al frontend local', async () => {
    // La preferencia operativa vive en <schema>.configuracion (ADR 0020).
    const filas = await driver.consultarComoAdministrador<{
      datos: { credencial: { urlVerificacionBase: string } };
    }>(`select datos from ${SCHEMA_DEMO}.configuracion where tenant_id = $1`, [TENANT_DEMO_ID]);
    expect(filas[0].datos.credencial.urlVerificacionBase).toBe('http://localhost:3000/verificar');
  });
});
