// RLS de la declaración jurada de atención (RN-3.25 a RN-3.30, ADR 0032).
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

describe('RLS: declaración jurada de atención', () => {
  let driver: PgliteDriver;
  let cerrar: () => Promise<void>;
  let textoId = '';

  beforeAll(async () => {
    ({ driver, cerrar } = await crearBaseRls());
    const texto = await driver.consultarComoAdministrador<{ id: string }>(
      `select id from ${SCHEMA_A}.declaracion_jurada_textos where tenant_id = $1 and vigente`,
      [TENANT_A],
    );
    textoId = texto[0].id;
  }, 120000);

  afterAll(async () => {
    await cerrar();
  });

  const entrada = (profesionalId: string, usuarioId: string) => ({
    sql: `insert into declaraciones_juradas(
            tenant_id, profesional_id, texto_id, texto_version, texto_snapshot,
            modalidad, detalle, metodo, evidencia, usuario_id
          ) values($1,$2,$3,1,'snapshot ficticio','ambos','Detalle interno ficticio',
                   'aceptacion_digital','{"ip":null,"userAgent":null}'::jsonb,$4)`,
    params: [TENANT_A, profesionalId, textoId, usuarioId],
  });

  it('la versión provisional quedó sembrada y vigente en el tenant', () => {
    expect(textoId).toBeTruthy();
  });

  it('el profesional inserta solo su propia declaración con su usuario', async () => {
    const creada = await comoRol(driver, profesional(TENANT_A, PROF_A1), async (trx) => {
      const e = entrada(PROF_A1, 'aa000000-0000-4000-8000-0000000000d1');
      await trx.query(e.sql, e.params);
      return trx.query<{ id: string }>('select id from declaraciones_juradas');
    });
    expect(creada).toHaveLength(1);

    // Otro legajo: la política lo rechaza.
    await expect(
      comoRol(driver, profesional(TENANT_A, PROF_A1), (trx) => {
        const e = entrada(PROF_A2, 'aa000000-0000-4000-8000-0000000000d1');
        return trx.query(e.sql, e.params);
      }),
    ).rejects.toMatchObject({ codigo: '42501' });

    // Su legajo pero usuario distinto (suplantación de declarante): también rechazado.
    await expect(
      comoRol(driver, profesional(TENANT_A, PROF_A1), (trx) => {
        const e = entrada(PROF_A1, randomUUID());
        return trx.query(e.sql, e.params);
      }),
    ).rejects.toMatchObject({ codigo: '42501' });
  });

  it('el profesional lee solo las propias; directivos y administración leen todas', async () => {
    const propias = await comoRol(driver, profesional(TENANT_A, PROF_A1), (trx) =>
      trx.query<{ id: string }>('select id from declaraciones_juradas'),
    );
    expect(propias).toHaveLength(1);

    for (const rol of [presidencia, secretaria]) {
      const todas = await comoRol(driver, rol(TENANT_A), (trx) =>
        trx.query<{ id: string }>('select id from declaraciones_juradas'),
      );
      expect(todas.length).toBeGreaterThanOrEqual(1);
    }
  });

  it('tesoreria y paciente no tienen acceso alguno', async () => {
    for (const rol of [tesoreria, paciente]) {
      const filas = await comoRol(driver, rol(TENANT_A), (trx) =>
        trx.query<{ id: string }>('select id from declaraciones_juradas'),
      );
      expect(filas).toHaveLength(0);
      const textos = await comoRol(driver, rol(TENANT_A), (trx) =>
        trx.query<{ id: string }>('select id from declaracion_jurada_textos'),
      );
      expect(textos).toHaveLength(0);
    }
  });

  it('las filas firmadas son inmutables salvo vigente a reemplazada, y no se borran', async () => {
    // La transición permitida funciona para el propio profesional.
    await comoRol(driver, profesional(TENANT_A, PROF_A1), (trx) =>
      trx.query(
        `update declaraciones_juradas set estado = 'reemplazada'
         where estado = 'vigente'`,
      ),
    );

    // Editar el detalle lo impide el trigger aunque la política lo permita.
    await expect(
      comoRol(driver, sistema(TENANT_A), (trx) =>
        trx.query(`update declaraciones_juradas set detalle = 'otro detalle'`),
      ),
    ).rejects.toThrow();

    // Volver atrás la transición también lo impide el trigger.
    await expect(
      comoRol(driver, sistema(TENANT_A), (trx) =>
        trx.query(`update declaraciones_juradas set estado = 'vigente'`),
      ),
    ).rejects.toThrow();

    // DELETE físico revocado.
    await expect(
      comoRol(driver, sistema(TENANT_A), (trx) => trx.query('delete from declaraciones_juradas')),
    ).rejects.toMatchObject({ codigo: '42501' });
  });

  it('el contenido del texto es inmutable y solo presidencia/administración crean versiones', async () => {
    // El profesional no crea versiones.
    await expect(
      comoRol(driver, profesional(TENANT_A, PROF_A1), (trx) =>
        trx.query(
          `insert into declaracion_jurada_textos(tenant_id, version, texto, vigente)
           values($1, 99, 'texto ficticio de versión no permitida para profesional', false)`,
          [TENANT_A],
        ),
      ),
    ).rejects.toMatchObject({ codigo: '42501' });

    // Presidencia sí crea.
    const creada = await comoRol(driver, presidencia(TENANT_A), (trx) =>
      trx.query<{ id: string }>(
        `insert into declaracion_jurada_textos(tenant_id, version, texto, vigente)
         values($1, 90, 'texto ficticio histórico de prueba para validar permisos', false)
         returning id`,
        [TENANT_A],
      ),
    );
    expect(creada).toHaveLength(1);

    // El texto de una versión no se edita jamás (trigger), ni por sistema.
    await expect(
      comoRol(driver, sistema(TENANT_A), (trx) =>
        trx.query(`update declaracion_jurada_textos set texto = 'edición prohibida'`),
      ),
    ).rejects.toThrow();
  });

  it('el aislamiento entre tenants oculta las declaraciones ajenas', async () => {
    const filas = await comoRol(driver, presidencia(TENANT_B), (trx) =>
      trx.query<{ id: string }>(`select id from ${SCHEMA_A}.declaraciones_juradas`),
    );
    expect(filas).toHaveLength(0);
  });
});
