// El seed corre dos veces sin error y deja los conteos estables (idempotente).
import { PgliteDriver } from '../../src/database/drivers/pglite.driver';
import { crearBaseDePrueba } from '../helpers/base-de-prueba';
import { ejecutarSeed } from '../../src/cli/seed';
import { TENANT_DEMO_B_ID, TENANT_DEMO_ID } from '../../src/modules/auth/drivers/usuarios-dev';

async function conteos(driver: PgliteDriver): Promise<Record<string, number>> {
  const tablas = [
    'tenants',
    'usuarios',
    'usuario_institucion',
    'membresias',
    'roles_plataforma',
    'profesionales',
    'profesionales_datos_personales',
    'tipos_documento',
    'documentos',
    'credenciales',
    'formaciones',
    'contenidos',
  ];
  const resultado: Record<string, number> = {};
  for (const tabla of tablas) {
    const filas = await driver.consultarComoAdministrador<{ n: string }>(
      `select count(*)::text as n from public.${tabla}`,
    );
    resultado[tabla] = Number(filas[0].n);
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

    expect(primeros['tenants']).toBe(2);
    expect(primeros['profesionales']).toBe(35);
    expect(primeros['profesionales_datos_personales']).toBe(35);
    expect(primeros['usuarios']).toBeGreaterThanOrEqual(16);
    expect(primeros['membresias']).toBeGreaterThanOrEqual(15);
    expect(primeros['roles_plataforma']).toBe(1);
    expect(primeros['documentos']).toBeGreaterThan(0);
    expect(primeros['credenciales']).toBeGreaterThan(0);
    expect(primeros['formaciones']).toBeGreaterThan(0);
    expect(primeros['contenidos']).toBeGreaterThan(0);
  }, 120000);

  it('MP-0001 del tenant demo queda vinculado al usuario dev profesional', async () => {
    const filas = await driver.consultarComoAdministrador<{ user_id: string }>(
      `select user_id from public.profesionales where tenant_id = $1 and matricula = 'MP-0001'`,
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
    const filas = await driver.consultarComoAdministrador<{
      configuracion: { credencial: { urlVerificacionBase: string } };
    }>('select configuracion from public.tenants where id = $1', [TENANT_DEMO_ID]);
    expect(filas[0].configuracion.credencial.urlVerificacionBase).toBe(
      'http://localhost:3000/verificar',
    );
  });
});
