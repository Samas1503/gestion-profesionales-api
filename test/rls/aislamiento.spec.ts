// RLS: aislamiento entre tenants. El tenant A no ve ni escribe filas del B.
import { ErrorDeBaseDeDatos } from '../../src/database/errores-base-de-datos';
import { PgliteDriver } from '../../src/database/drivers/pglite.driver';
import { comoRol, crearBaseRls, presidencia, PROF_B1, TENANT_A, TENANT_B } from './util-rls';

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
      trx.query<{ id: string }>('select id from public.profesionales'),
    );
    expect(filas.length).toBeGreaterThan(0);
    expect(filas.map((f) => f.id)).not.toContain(PROF_B1);
  });

  it('presidencia del tenant B no ve profesionales del tenant A', async () => {
    const filas = await comoRol(driver, presidencia(TENANT_B), (trx) =>
      trx.query<{ id: string }>('select id from public.profesionales'),
    );
    expect(filas).toHaveLength(1);
    expect(filas[0].id).toBe(PROF_B1);
  });

  it('no puede insertar un profesional con el tenant_id de otro tenant', async () => {
    await expect(
      comoRol(driver, presidencia(TENANT_A), (trx) =>
        trx.query(
          `insert into public.profesionales (tenant_id, nombre_completo, matricula)
           values ($1, 'Intruso Ejemplo', 'MP-9999')`,
          [TENANT_B],
        ),
      ),
    ).rejects.toMatchObject({ codigo: '42501' });
  });

  it('no puede actualizar filas del otro tenant', async () => {
    const filas = await comoRol(driver, presidencia(TENANT_A), (trx) =>
      trx.query<{ id: string }>(
        `update public.profesionales set nombre_completo = 'Cambiado Ejemplo'
         where tenant_id = $1 returning id`,
        [TENANT_B],
      ),
    );
    expect(filas).toHaveLength(0);
  });

  it('el error de inserción cruzada es ErrorDeBaseDeDatos', async () => {
    const error = await comoRol(driver, presidencia(TENANT_A), (trx) =>
      trx.query(
        `insert into public.profesionales (tenant_id, nombre_completo, matricula)
         values ($1, 'Intruso Ejemplo', 'MP-9998')`,
        [TENANT_B],
      ),
    ).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ErrorDeBaseDeDatos);
  });
});
