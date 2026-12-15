// RLS e invariantes de la precarga automática de cuentas (ADR 0023): la fila
// no es un recurso operativo del profesional; solo presidencia/secretaría o el
// sistema la ven para revisión, y la materialización entra por la función
// definer aunque el primer ingreso todavía no tenga membresía.
import { randomUUID } from 'node:crypto';
import { PgliteDriver } from '../../src/database/drivers/pglite.driver';
import {
  comoRol,
  crearBaseRls,
  paciente,
  presidencia,
  PROF_A2,
  profesional,
  PROF_A1,
  SCHEMA_A,
  secretaria,
  sinRol,
  TENANT_A,
  TENANT_B,
  tesoreria,
} from './util-rls';

const EMAIL = 'precarga.rls@ejemplo.invalid';

describe('RLS: precargas de cuenta automática', () => {
  let driver: PgliteDriver;
  let cerrar: () => Promise<void>;

  beforeAll(async () => {
    ({ driver, cerrar } = await crearBaseRls());
    await driver.consultarComoAdministrador(
      `insert into ${SCHEMA_A}.precargas_cuenta_profesional(tenant_id, profesional_id, email)
       values ($1,$2,$3)`,
      [TENANT_A, PROF_A2, EMAIL],
    );
  });
  afterAll(async () => {
    await cerrar();
  });

  it('presidencia y secretaría revisan; profesional, tesorería y paciente no ven la precarga', async () => {
    for (const settings of [presidencia(TENANT_A), secretaria(TENANT_A)]) {
      const filas = await comoRol(driver, settings, (trx) =>
        trx.query('select profesional_id from precargas_cuenta_profesional'),
      );
      expect(filas.length).toBeGreaterThan(0);
    }
    for (const settings of [
      profesional(TENANT_A, PROF_A1),
      tesoreria(TENANT_A),
      paciente(TENANT_A),
    ]) {
      const filas = await comoRol(driver, settings, (trx) =>
        trx.query('select profesional_id from precargas_cuenta_profesional'),
      );
      expect(filas).toHaveLength(0);
    }
    const cruzado = await comoRol(driver, presidencia(TENANT_B), (trx) =>
      trx.query('select profesional_id from precargas_cuenta_profesional'),
    );
    expect(cruzado).toHaveLength(0);
  });

  it('profesional, tesorería y paciente no insertan precargas directamente', async () => {
    for (const settings of [
      profesional(TENANT_A, PROF_A1),
      tesoreria(TENANT_A),
      paciente(TENANT_A),
    ]) {
      await expect(
        comoRol(driver, settings, (trx) =>
          trx.query(
            `insert into precargas_cuenta_profesional(tenant_id, profesional_id, email)
             values ($1,$2,'directa@ejemplo.invalid')`,
            [TENANT_A, PROF_A1],
          ),
        ),
      ).rejects.toMatchObject({ codigo: '42501' });
    }
  });

  it('la función definer materializa sin membresía previa y respeta el schema del tenant', async () => {
    const userId = randomUUID();
    const resultado = await comoRol(driver, sinRol(TENANT_A), (trx) =>
      trx.query<{ resultado: string; profesional_id: string }>(
        'select * from completar_vinculacion_google($1,$2,$3,$4)',
        [TENANT_A, userId, `  ${EMAIL.toUpperCase()}  `, 'dev'],
      ),
    );
    expect(resultado[0]).toMatchObject({ resultado: 'vinculada', profesional_id: PROF_A2 });

    await expect(
      comoRol(driver, sinRol(TENANT_A), (trx) =>
        trx.query('select * from completar_vinculacion_google($1,$2,$3,$4)', [
          TENANT_B,
          randomUUID(),
          EMAIL,
          'dev',
        ]),
      ),
    ).resolves.toEqual([
      expect.objectContaining({ resultado: 'sin_coincidencia', motivo: 'sin_precarga_unica' }),
    ]);
  });

  it('el índice impide dos legajos vigentes del tenant con el mismo user_id', async () => {
    const userId = randomUUID();
    const a = randomUUID();
    const b = randomUUID();
    await driver.consultarComoAdministrador(
      `insert into ${SCHEMA_A}.profesionales(id, tenant_id, user_id, nombre_completo, matricula, estado_habilitacion)
       values ($1,$2,$3,'Uno Duplicado Ejemplo','MP-DU-1','habilitado')`,
      [a, TENANT_A, userId],
    );
    await expect(
      driver.consultarComoAdministrador(
        `insert into ${SCHEMA_A}.profesionales(id, tenant_id, user_id, nombre_completo, matricula, estado_habilitacion)
         values ($1,$2,$3,'Dos Duplicado Ejemplo','MP-DU-2','habilitado')`,
        [b, TENANT_A, userId],
      ),
    ).rejects.toBeTruthy();
  });
});
