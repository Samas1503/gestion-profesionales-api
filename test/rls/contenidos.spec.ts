// RLS y constraints de contenidos (etapa 3), más las funciones públicas.
// ADR 0020: la tabla y las funciones públicas son tenant-local; dentro de la
// transacción del tenant van sin calificar.
import { PgliteDriver } from '../../src/database/drivers/pglite.driver';
import {
  comoRol,
  CONTENIDO_BORRADOR,
  CONTENIDO_PUBLICADO,
  CONTENIDO_TERMINADO,
  crearBaseRls,
  presidencia,
  SCHEMA_A,
  secretaria,
  sinRol,
  sistema,
  TENANT_A,
  tesoreria,
} from './util-rls';

describe('RLS: contenidos del portal (etapa 3)', () => {
  let driver: PgliteDriver;
  let cerrar: () => Promise<void>;

  beforeAll(async () => {
    ({ driver, cerrar } = await crearBaseRls());
  });
  afterAll(async () => {
    await cerrar();
  });

  it('sin rol solo ve contenidos publicados', async () => {
    const filas = await comoRol(driver, sinRol(TENANT_A), (trx) =>
      trx.query<{ id: string }>('select id from contenidos'),
    );
    const ids = filas.map((f) => f.id);
    expect(ids).toContain(CONTENIDO_PUBLICADO);
    expect(ids).not.toContain(CONTENIDO_BORRADOR);
  });

  it('presidencia ve también los no publicados', async () => {
    const filas = await comoRol(driver, presidencia(TENANT_A), (trx) =>
      trx.query<{ id: string }>('select id from contenidos'),
    );
    expect(filas.map((f) => f.id)).toContain(CONTENIDO_BORRADOR);
  });

  it('tesoreria no inserta contenidos', async () => {
    await expect(
      comoRol(driver, tesoreria(TENANT_A), (trx) =>
        trx.query(
          `insert into contenidos (tenant_id, tipo, titulo) values ($1, 'curso', 'Curso prohibido')`,
          [TENANT_A],
        ),
      ),
    ).rejects.toMatchObject({ codigo: '42501' });
  });

  it('tesoreria no edita contenidos (cero filas)', async () => {
    const filas = await comoRol(driver, tesoreria(TENANT_A), (trx) =>
      trx.query<{ id: string }>(
        `update contenidos set titulo = 'Editado' where id = $1 returning id`,
        [CONTENIDO_PUBLICADO],
      ),
    );
    expect(filas).toHaveLength(0);
  });

  it('secretaria inserta y edita contenidos', async () => {
    const filas = await comoRol(driver, secretaria(TENANT_A), (trx) =>
      trx.query<{ id: string }>(
        `insert into contenidos (tenant_id, tipo, titulo, publicado)
         values ($1, 'evento', 'Evento ficticio de secretaría', false) returning id`,
        [TENANT_A],
      ),
    );
    expect(filas).toHaveLength(1);
    const editadas = await comoRol(driver, secretaria(TENANT_A), (trx) =>
      trx.query<{ id: string }>(
        `update contenidos set publicado = true where id = $1 returning id`,
        [filas[0].id],
      ),
    );
    expect(editadas).toHaveLength(1);
  });

  it('sistema inserta contenidos (importador y seed, D22)', async () => {
    const filas = await comoRol(driver, sistema(TENANT_A), (trx) =>
      trx.query<{ id: string }>(
        `insert into contenidos (tenant_id, tipo, titulo) values ($1, 'legislacion', 'Norma ficticia') returning id`,
        [TENANT_A],
      ),
    );
    expect(filas).toHaveLength(1);
  });

  it('abierto_otras_provincias en autoridad viola el CHECK (23514)', async () => {
    await expect(
      comoRol(driver, sistema(TENANT_A), (trx) =>
        trx.query(
          `insert into contenidos (tenant_id, tipo, titulo, abierto_otras_provincias)
           values ($1, 'autoridad', 'Autoridad ficticia inválida', true)`,
          [TENANT_A],
        ),
      ),
    ).rejects.toMatchObject({ codigo: '23514' });
  });

  it('inicio posterior a fin viola el CHECK (23514)', async () => {
    await expect(
      comoRol(driver, sistema(TENANT_A), (trx) =>
        trx.query(
          `insert into contenidos (tenant_id, tipo, titulo, inicio, fin)
           values ($1, 'curso', 'Curso ficticio invertido', '2027-05-02T09:00:00-03:00', '2027-05-01T09:00:00-03:00')`,
          [TENANT_A],
        ),
      ),
    ).rejects.toMatchObject({ codigo: '23514' });
  });

  it('contenidos_publicos solo devuelve columnas públicas y publicados vigentes', async () => {
    const filas = await driver.consultarComoAdministrador<Record<string, unknown>>(
      `select * from ${SCHEMA_A}.contenidos_publicos($1, null, null, true, null, null, null)`,
      [TENANT_A],
    );
    expect(filas.length).toBeGreaterThan(0);
    for (const fila of filas) {
      expect(Object.keys(fila).sort()).toEqual([
        'abierto_otras_provincias',
        'cuerpo',
        'fin',
        'id',
        'inicio',
        // tiene_portada es un flag derivado: no expone archivoId ni ruta.
        'tiene_portada',
        'tipo',
        'titulo',
      ]);
    }
    const ids = filas.map((f) => f['id']);
    expect(ids).toContain(CONTENIDO_PUBLICADO);
    expect(ids).not.toContain(CONTENIDO_BORRADOR);
    expect(ids).not.toContain(CONTENIDO_TERMINADO);
  });

  it('contenidos_publicos con vigentes=false incluye terminados', async () => {
    const filas = await driver.consultarComoAdministrador<{ id: string }>(
      `select * from ${SCHEMA_A}.contenidos_publicos($1, null, null, false, null, null, null)`,
      [TENANT_A],
    );
    expect(filas.map((f) => f.id)).toContain(CONTENIDO_TERMINADO);
  });

  it('contenidos_publicos filtra por tipo y abierto a otras provincias', async () => {
    const filas = await driver.consultarComoAdministrador<{ id: string }>(
      `select * from ${SCHEMA_A}.contenidos_publicos($1, 'curso', true, true, null, null, null)`,
      [TENANT_A],
    );
    expect(filas.map((f) => f.id)).toEqual([CONTENIDO_PUBLICADO]);
  });

  it('contenido_publico de un borrador devuelve cero filas (como inexistente)', async () => {
    const filas = await driver.consultarComoAdministrador<Record<string, unknown>>(
      `select * from ${SCHEMA_A}.contenido_publico($1, $2)`,
      [TENANT_A, CONTENIDO_BORRADOR],
    );
    expect(filas).toHaveLength(0);
  });

  it('contenido_publico de un publicado devuelve la fila', async () => {
    const filas = await driver.consultarComoAdministrador<Record<string, unknown>>(
      `select * from ${SCHEMA_A}.contenido_publico($1, $2)`,
      [TENANT_A, CONTENIDO_PUBLICADO],
    );
    expect(filas).toHaveLength(1);
    expect(Object.keys(filas[0]).sort()).not.toContain('publicado');
  });
});
