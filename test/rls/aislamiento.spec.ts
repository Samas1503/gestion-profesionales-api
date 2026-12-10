// RLS: aislamiento entre tenants (ADR 0020). El tenant A no ve ni escribe
// filas del B: cada uno vive en su schema tenant_<slug_seguro>_<uuid12> y RLS sigue activo
// como segunda línea (el tenant_id del contexto debe coincidir con la fila).
import { ErrorDeBaseDeDatos } from '../../src/database/errores-base-de-datos';
import { PgliteDriver } from '../../src/database/drivers/pglite.driver';
import {
  comoRol,
  crearBaseRls,
  presidencia,
  PROF_B1,
  SCHEMA_A,
  SCHEMA_B,
  sistema,
  TENANT_A,
  TENANT_B,
} from './util-rls';

describe('RLS: aislamiento entre tenants', () => {
  let driver: PgliteDriver;
  let cerrar: () => Promise<void>;

  beforeAll(async () => {
    ({ driver, cerrar } = await crearBaseRls());
  });
  afterAll(async () => {
    await cerrar();
  });

  it('presidencia del tenant A no ve profesionales del tenant B', async () => {
    const filas = await comoRol(driver, presidencia(TENANT_A), (trx) =>
      trx.query<{ id: string }>('select id from profesionales'),
    );
    expect(filas.length).toBeGreaterThan(0);
    expect(filas.map((f) => f.id)).not.toContain(PROF_B1);
  });

  it('presidencia del tenant B no ve profesionales del tenant A', async () => {
    const filas = await comoRol(driver, presidencia(TENANT_B), (trx) =>
      trx.query<{ id: string }>('select id from profesionales'),
    );
    expect(filas).toHaveLength(1);
    expect(filas[0].id).toBe(PROF_B1);
  });

  it('el search_path del tenant A no resuelve las tablas del B sin calificar', async () => {
    // La tabla `profesionales` sin calificar en la transacción del tenant A es
    // la del schema A: el schema B queda inalcanzable salvo calificación explícita.
    const filas = await comoRol(driver, sistema(TENANT_A), (trx) =>
      trx.query<{ tenant_id: string }>('select distinct tenant_id from profesionales'),
    );
    expect(filas.map((f) => f.tenant_id)).toEqual([TENANT_A]);
  });

  it('no puede insertar en el schema del otro tenant: RLS da 42501', async () => {
    // El rol pasa la política de roles, así que el único rechazo es el
    // aislamiento: el tenant_id de la fila no coincide con el del contexto.
    await expect(
      comoRol(driver, presidencia(TENANT_A), (trx) =>
        trx.query(
          `insert into ${SCHEMA_B}.profesionales (tenant_id, nombre_completo, matricula)
           values ($1, 'Intruso Ejemplo', 'MP-9999')`,
          [TENANT_B],
        ),
      ),
    ).rejects.toMatchObject({ codigo: '42501' });
  });

  it('ni siquiera lectura del schema del otro tenant: RLS devuelve cero filas', async () => {
    const filas = await comoRol(driver, sistema(TENANT_A), (trx) =>
      trx.query<{ id: string }>(`select id from ${SCHEMA_B}.profesionales`),
    );
    expect(filas).toHaveLength(0);
  });

  it('el tenant_id de otro tenant en el propio schema: RLS rechaza primero (42501)', async () => {
    // Como app_user el WITH CHECK de la política de aislamiento se evalúa antes
    // que el CHECK de la tabla: ambos codifican el tenant actual, así que en la
    // transacción del tenant siempre gana RLS.
    await expect(
      comoRol(driver, sistema(TENANT_A), (trx) =>
        trx.query(
          `insert into profesionales (tenant_id, nombre_completo, matricula)
           values ($1, 'Intruso Ejemplo', 'MP-9999')`,
          [TENANT_B],
        ),
      ),
    ).rejects.toMatchObject({ codigo: '42501' });
  });

  it('sin RLS (rol administrador) el CHECK fijo del schema rechaza el tenant ajeno (23514)', async () => {
    // El owner bypassea las políticas: ahí sí alcanza la invariante renderizada
    // del template (tenant_id = TENANT_A literal). El error crudo de PGlite
    // expone `code`, no el `codigo` normalizado del driver.
    await expect(
      driver.ejecutarComoAdministrador(
        `insert into ${SCHEMA_A}.profesionales (tenant_id, nombre_completo, matricula)
         values ('${TENANT_B}', 'Intruso Ejemplo', 'MP-9999')`,
      ),
    ).rejects.toMatchObject({ code: '23514', constraint: 'profesionales_tenant_fijo_chk' });
  });

  it('no puede actualizar filas del otro tenant', async () => {
    const filas = await comoRol(driver, presidencia(TENANT_A), (trx) =>
      trx.query<{ id: string }>(
        `update ${SCHEMA_B}.profesionales set nombre_completo = 'Cambiado Ejemplo'
         where tenant_id = $1 returning id`,
        [TENANT_B],
      ),
    );
    expect(filas).toHaveLength(0);
  });

  it('el error de inserción cruzada es ErrorDeBaseDeDatos', async () => {
    const error = await comoRol(driver, presidencia(TENANT_A), (trx) =>
      trx.query(
        `insert into ${SCHEMA_B}.profesionales (tenant_id, nombre_completo, matricula)
         values ($1, 'Intruso Ejemplo', 'MP-9998')`,
        [TENANT_B],
      ),
    ).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ErrorDeBaseDeDatos);
  });

  it('la función pública del schema B no devuelve datos del tenant A', async () => {
    // Las funciones SECURITY DEFINER del tenant filtran por el tenant_id del
    // propio schema: con el id de A devuelven cero filas, nunca datos de otro.
    const filas = await driver.consultarComoAdministrador<Record<string, unknown>>(
      `select * from ${SCHEMA_B}.padron_publico($1)`,
      [TENANT_A],
    );
    expect(filas).toHaveLength(0);
  });
});
