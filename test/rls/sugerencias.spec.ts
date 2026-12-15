// RLS del buzón interno de quejas y sugerencias (ADR 0024): el autor inserta
// solo su propia fila, la lectura inicial es exclusiva de presidencia/sistema y
// el contenido queda inmutable aun para un UPDATE directo.
import { randomUUID } from 'node:crypto';
import { PgliteDriver } from '../../src/database/drivers/pglite.driver';
import {
  comoRol,
  crearBaseRls,
  paciente,
  presidencia,
  PROF_A1,
  PROF_A2,
  profesional,
  SCHEMA_A,
  secretaria,
  sistema,
  TENANT_A,
  TENANT_B,
  tesoreria,
} from './util-rls';

async function insertarComoProfesional(
  driver: PgliteDriver,
  e: { id?: string; autor?: string; texto?: string },
): Promise<string> {
  const id = e.id ?? randomUUID();
  await comoRol(driver, profesional(TENANT_A, PROF_A1), (trx) =>
    trx.query(
      `insert into sugerencias(id,tenant_id,tipo,texto,autor_profesional_id)
       values ($1,$2,'sugerencia',$3,$4)`,
      [id, TENANT_A, e.texto ?? 'Texto ficticio suficientemente largo', e.autor ?? PROF_A1],
    ),
  );
  return id;
}

describe('RLS: sugerencias', () => {
  let driver: PgliteDriver;
  let cerrar: () => Promise<void>;

  beforeAll(async () => {
    ({ driver, cerrar } = await crearBaseRls());
  });
  afterAll(async () => {
    await cerrar();
  });

  it('el profesional inserta solamente filas cuyo autor es su propio legajo', async () => {
    const id = await insertarComoProfesional(driver, {});
    const sistemaLee = await comoRol(driver, sistema(TENANT_A), (trx) =>
      trx.query<{ autor_profesional_id: string }>(
        'select autor_profesional_id from sugerencias where id = $1::uuid',
        [id],
      ),
    );
    expect(sistemaLee).toEqual([{ autor_profesional_id: PROF_A1 }]);

    await expect(insertarComoProfesional(driver, { autor: PROF_A2 })).rejects.toMatchObject({
      codigo: '42501',
    });
    await expect(
      comoRol(driver, secretaria(TENANT_A), (trx) =>
        trx.query(
          `insert into sugerencias(id,tenant_id,tipo,texto,autor_profesional_id)
           values ($1,$2,'queja','Texto ajeno suficientemente largo',$3)`,
          [randomUUID(), TENANT_A, PROF_A1],
        ),
      ),
    ).rejects.toMatchObject({ codigo: '42501' });
  });

  it('solo presidencia lee dentro del tenant; ni el autor ni los demás roles ven filas', async () => {
    const id = await insertarComoProfesional(driver, {
      texto: 'Texto de lectura suficientemente largo',
    });
    const pres = await comoRol(driver, presidencia(TENANT_A), (trx) =>
      trx.query('select id from sugerencias where id = $1::uuid', [id]),
    );
    expect(pres).toHaveLength(1);

    for (const settings of [
      secretaria(TENANT_A),
      tesoreria(TENANT_A),
      paciente(TENANT_A),
      profesional(TENANT_A, PROF_A1),
    ]) {
      const filas = await comoRol(driver, settings, (trx) =>
        trx.query('select id from sugerencias where id = $1::uuid', [id]),
      );
      expect(filas).toHaveLength(0);
    }
  });

  it('presidencia actualiza gestión, pero texto/tipo/autor quedan inmutables y no hay delete físico', async () => {
    const id = await insertarComoProfesional(driver, {
      texto: 'Texto gestionable suficientemente largo',
    });
    await comoRol(driver, presidencia(TENANT_A), (trx) =>
      trx.query(
        `update sugerencias
         set estado = 'en_revision', respuesta = 'Respuesta ficticia suficiente', respondida_en = now()
         where id = $1::uuid`,
        [id],
      ),
    );
    const gestion = await comoRol(driver, presidencia(TENANT_A), (trx) =>
      trx.query<{ estado: string; respuesta: string }>(
        'select estado, respuesta from sugerencias where id = $1::uuid',
        [id],
      ),
    );
    expect(gestion).toEqual([
      { estado: 'en_revision', respuesta: 'Respuesta ficticia suficiente' },
    ]);

    await expect(
      comoRol(driver, presidencia(TENANT_A), (trx) =>
        trx.query('update sugerencias set texto = $2 where id = $1::uuid', [
          id,
          'Texto alterado suficientemente largo',
        ]),
      ),
    ).rejects.toMatchObject({ codigo: '42501' });
    await expect(
      driver.consultarComoAdministrador(
        `update ${SCHEMA_A}.sugerencias set autor_profesional_id = $2 where id = $1::uuid`,
        [id, PROF_A2],
      ),
    ).rejects.toBeTruthy();
    await expect(
      comoRol(driver, presidencia(TENANT_A), (trx) =>
        trx.query('delete from sugerencias where id = $1::uuid', [id]),
      ),
    ).rejects.toMatchObject({ codigo: '42501' });
  });

  it('no hay visibilidad cruzada entre tenants', async () => {
    const id = await insertarComoProfesional(driver, {
      texto: 'Texto aislado suficientemente largo',
    });
    const enB = await comoRol(driver, presidencia(TENANT_B), (trx) =>
      trx.query('select id from sugerencias where id = $1::uuid', [id]),
    );
    expect(enB).toHaveLength(0);
    const enA = await comoRol(driver, presidencia(TENANT_A), (trx) =>
      trx.query('select id from sugerencias where id = $1::uuid', [id]),
    );
    expect(enA).toHaveLength(1);
  });
});
