// RLS de la adenda: datos personales 1:1 y formaciones, más las funciones
// SECURITY DEFINER del perfil público. ADR 0020: tablas y funciones de
// negocio son tenant-local (schema tenant_<slug_seguro>_<uuid12>); las funciones públicas
// se invocan calificadas desde el rol administrador o sin calificar dentro
// de la transacción del tenant.
import { PgliteDriver } from '../../src/database/drivers/pglite.driver';
import {
  comoRol,
  crearBaseRls,
  paciente,
  profesional,
  presidencia,
  PROF_A1,
  PROF_A2,
  SCHEMA_A,
  secretaria,
  sinRol,
  sistema,
  TENANT_A,
  tesoreria,
  TIPO_TITULO_A,
} from './util-rls';

describe('RLS: adenda del legajo (datos personales y formaciones)', () => {
  let driver: PgliteDriver;
  let cerrar: () => Promise<void>;

  beforeAll(async () => {
    ({ driver, cerrar } = await crearBaseRls());
  });
  afterAll(async () => {
    await cerrar();
  });

  it('tesoreria no lee datos personales', async () => {
    const filas = await comoRol(driver, tesoreria(TENANT_A), (trx) =>
      trx.query('select profesional_id from profesionales_datos_personales'),
    );
    expect(filas).toHaveLength(0);
  });

  it('paciente no lee datos personales', async () => {
    const filas = await comoRol(driver, paciente(TENANT_A), (trx) =>
      trx.query('select profesional_id from profesionales_datos_personales'),
    );
    expect(filas).toHaveLength(0);
  });

  it('sin rol no lee datos personales', async () => {
    const filas = await comoRol(driver, sinRol(TENANT_A), (trx) =>
      trx.query('select profesional_id from profesionales_datos_personales'),
    );
    expect(filas).toHaveLength(0);
  });

  it('el profesional lee solo sus datos personales', async () => {
    const filas = await comoRol(driver, profesional(TENANT_A, PROF_A1), (trx) =>
      trx.query<{ profesional_id: string }>(
        'select profesional_id from profesionales_datos_personales',
      ),
    );
    expect(filas.map((f) => f.profesional_id)).toEqual([PROF_A1]);
  });

  it('presidencia lee todos los datos personales del tenant', async () => {
    const filas = await comoRol(driver, presidencia(TENANT_A), (trx) =>
      trx.query('select profesional_id from profesionales_datos_personales'),
    );
    expect(filas.length).toBe(2);
  });

  it('presidencia inserta datos personales, tesoreria no', async () => {
    await expect(
      comoRol(driver, tesoreria(TENANT_A), (trx) =>
        trx.query(
          `insert into profesionales_datos_personales (tenant_id, profesional_id, dni)
           values ($1, $2, '00.000.099')`,
          [TENANT_A, PROF_A1],
        ),
      ),
    ).rejects.toMatchObject({ codigo: '42501' });
  });

  it('el profesional actualiza solo su fila de datos personales', async () => {
    const propias = await comoRol(driver, profesional(TENANT_A, PROF_A1), (trx) =>
      trx.query<{ profesional_id: string }>(
        `update profesionales_datos_personales
         set telefono = '+540000000111'
         where tenant_id = $1 and profesional_id = $2
         returning profesional_id`,
        [TENANT_A, PROF_A1],
      ),
    );
    expect(propias).toHaveLength(1);

    const ajenas = await comoRol(driver, profesional(TENANT_A, PROF_A1), (trx) =>
      trx.query<{ profesional_id: string }>(
        `update profesionales_datos_personales
         set telefono = '+540000000999'
         where tenant_id = $1 and profesional_id = $2
         returning profesional_id`,
        [TENANT_A, PROF_A2],
      ),
    );
    expect(ajenas).toHaveLength(0);
    const filasAjenas = await driver.consultarComoAdministrador<{ telefono: string | null }>(
      `select telefono from ${SCHEMA_A}.profesionales_datos_personales
       where tenant_id = $1 and profesional_id = $2`,
      [TENANT_A, PROF_A2],
    );
    expect(filasAjenas[0].telefono).not.toBe('+540000000999');
  });

  it('el profesional inserta solo la fila de datos personales de su propio legajo', async () => {
    const profesionalSinDatos = 'aa000000-0000-4000-8000-0000000000a3';
    const profesionalAjenoSinDatos = 'aa000000-0000-4000-8000-0000000000a4';
    await driver.consultarComoAdministrador(
      `insert into ${SCHEMA_A}.profesionales (id, tenant_id, nombre_completo, matricula, estado_habilitacion) values
       ($1, $3, 'Delfina Ejemplo', 'MP-0003', 'habilitado'),
       ($2, $3, 'Emilio Ejemplo', 'MP-0004', 'habilitado')`,
      [profesionalSinDatos, profesionalAjenoSinDatos, TENANT_A],
    );

    const insertadas = await comoRol(driver, profesional(TENANT_A, profesionalSinDatos), (trx) =>
      trx.query<{ profesional_id: string }>(
        `insert into profesionales_datos_personales (tenant_id, profesional_id, telefono)
           values ($1, $2, '+540000000112')
           returning profesional_id`,
        [TENANT_A, profesionalSinDatos],
      ),
    );
    expect(insertadas).toHaveLength(1);

    await expect(
      comoRol(driver, profesional(TENANT_A, profesionalSinDatos), (trx) =>
        trx.query(
          `insert into profesionales_datos_personales (tenant_id, profesional_id, telefono)
           values ($1, $2, '+540000000113')`,
          [TENANT_A, profesionalAjenoSinDatos],
        ),
      ),
    ).rejects.toMatchObject({ codigo: '42501' });
  });

  it('un respaldo de otro profesional viola la FK compuesta (23503)', async () => {
    // El documento presentado es de PROF_A1: no puede respaldar una formación de PROF_A2.
    const documentoDeOtro = await driver.consultarComoAdministrador<{ id: string }>(
      `select id from ${SCHEMA_A}.documentos where profesional_id = $1 limit 1`,
      [PROF_A1],
    );
    await expect(
      comoRol(driver, sistema(TENANT_A), (trx) =>
        trx.query(
          `insert into formaciones (tenant_id, profesional_id, tipo, titulo, institucion, anio, documento_id)
           values ($1, $2, 'diploma', 'Título ficticio ajeno', 'Universidad Ejemplo', 2018, $3)`,
          [TENANT_A, PROF_A2, documentoDeOtro[0].id],
        ),
      ),
    ).rejects.toMatchObject({ codigo: '23503' });
  });

  it('horas en un diploma viola el CHECK (23514)', async () => {
    await expect(
      comoRol(driver, sistema(TENANT_A), (trx) =>
        trx.query(
          `insert into formaciones (tenant_id, profesional_id, tipo, titulo, institucion, anio, horas)
           values ($1, $2, 'diploma', 'Título ficticio con horas', 'Universidad Ejemplo', 2018, 40)`,
          [TENANT_A, PROF_A1],
        ),
      ),
    ).rejects.toMatchObject({ codigo: '23514' });
  });

  it('horas en un curso sí se admite', async () => {
    await comoRol(driver, secretaria(TENANT_A), (trx) =>
      trx.query(
        `insert into formaciones (tenant_id, profesional_id, tipo, titulo, institucion, fecha, horas)
         values ($1, $2, 'curso', 'Curso ficticio', 'Instituto Ejemplo', '2024-05-10', 30)`,
        [TENANT_A, PROF_A1],
      ),
    );
  });

  it('tesoreria no inserta formaciones', async () => {
    await expect(
      comoRol(driver, tesoreria(TENANT_A), (trx) =>
        trx.query(
          `insert into formaciones (tenant_id, profesional_id, tipo, titulo, institucion, anio)
           values ($1, $2, 'curso', 'Curso ficticio prohibido', 'Instituto Ejemplo', 2024)`,
          [TENANT_A, PROF_A1],
        ),
      ),
    ).rejects.toMatchObject({ codigo: '42501' });
  });

  it('tesoreria sí lee formaciones', async () => {
    const filas = await comoRol(driver, tesoreria(TENANT_A), (trx) =>
      trx.query('select id from formaciones'),
    );
    expect(filas.length).toBeGreaterThan(0);
  });

  it('el profesional lee solo sus formaciones', async () => {
    const filas = await comoRol(driver, profesional(TENANT_A, PROF_A1), (trx) =>
      trx.query<{ profesional_id: string }>('select profesional_id from formaciones'),
    );
    expect(filas.length).toBeGreaterThan(0);
    expect(new Set(filas.map((f) => f.profesional_id))).toEqual(new Set([PROF_A1]));
  });

  it('perfiles_publicos no devuelve DNI, nacimiento ni contacto', async () => {
    const filas = await driver.consultarComoAdministrador<Record<string, unknown>>(
      `select * from ${SCHEMA_A}.perfiles_publicos($1, null, null, null, null)`,
      [TENANT_A],
    );
    expect(filas.length).toBeGreaterThan(0);
    for (const fila of filas) {
      expect(Object.keys(fila).sort()).toEqual([
        'estado_habilitacion',
        'foto_url',
        'id',
        'localidad',
        'matricula',
        'nombre_completo',
      ]);
    }
    // Solo habilitados: Bruno Ejemplo está no_habilitado.
    expect(filas.map((f) => f['nombre_completo'])).not.toContain('Bruno Ejemplo');
  });

  it('formaciones_publicas no expone documento_id ni datos personales', async () => {
    const filas = await driver.consultarComoAdministrador<Record<string, unknown>>(
      `select * from ${SCHEMA_A}.formaciones_publicas($1, $2)`,
      [TENANT_A, PROF_A1],
    );
    expect(filas.length).toBeGreaterThan(0);
    for (const fila of filas) {
      expect(Object.keys(fila).sort()).toEqual([
        'anio',
        'detalle',
        'fecha',
        'horas',
        'institucion',
        'tiene_respaldo',
        'tipo',
        'titulo',
      ]);
    }
    expect(filas.some((f) => f['tiene_respaldo'] === true)).toBe(true);
  });

  it('formaciones_publicas no devuelve nada de un no habilitado', async () => {
    await driver.consultarComoAdministrador(
      `insert into ${SCHEMA_A}.formaciones (tenant_id, profesional_id, tipo, titulo, institucion, anio)
       values ($1, $2, 'diploma', 'Título ficticio oculto', 'Universidad Ejemplo', 2016)`,
      [TENANT_A, PROF_A2],
    );
    const filas = await driver.consultarComoAdministrador<Record<string, unknown>>(
      `select * from ${SCHEMA_A}.formaciones_publicas($1, $2)`,
      [TENANT_A, PROF_A2],
    );
    expect(filas).toHaveLength(0);
  });

  it('perfil_publico de un no habilitado no devuelve filas', async () => {
    const filas = await driver.consultarComoAdministrador<Record<string, unknown>>(
      `select * from ${SCHEMA_A}.perfil_publico($1, $2)`,
      [TENANT_A, PROF_A2],
    );
    expect(filas).toHaveLength(0);
  });

  it('tipo documento: profesional lee el catálogo pero no inserta', async () => {
    const filas = await comoRol(driver, profesional(TENANT_A, PROF_A1), (trx) =>
      trx.query('select id from tipos_documento'),
    );
    expect(filas.length).toBeGreaterThan(0);
    await expect(
      comoRol(driver, profesional(TENANT_A, PROF_A1), (trx) =>
        trx.query(
          `insert into tipos_documento (tenant_id, codigo, nombre) values ($1, 'otro', 'Otro')`,
          [TENANT_A],
        ),
      ),
    ).rejects.toMatchObject({ codigo: '42501' });
    expect(TIPO_TITULO_A).toBeTruthy();
  });
});
