// RLS del circuito de solicitudes públicas de matriculación: la escritura sin
// cuenta solo entra por la función definer; la tabla nunca tiene INSERT directo.
import { PgliteDriver } from '../../src/database/drivers/pglite.driver';
import {
  comoRol,
  crearBaseRls,
  presidencia,
  SCHEMA_A,
  SCHEMA_B,
  secretaria,
  sinRol,
  sistema,
  TENANT_A,
  TENANT_B,
  tesoreria,
} from './util-rls';

describe('RLS: solicitudes de matriculación', () => {
  let driver: PgliteDriver;
  let cerrar: () => Promise<void>;

  beforeAll(async () => {
    ({ driver, cerrar } = await crearBaseRls());
  });
  afterAll(async () => {
    await cerrar();
  });

  it('sin rol no puede insertar directo ni leer; la función definer sí registra la solicitud pública', async () => {
    await expect(
      comoRol(driver, sinRol(TENANT_A), (trx) =>
        trx.query(
          `insert into solicitudes_matriculacion(tenant_id,nombre_completo,email,telefono)
           values ($1,'Ana Solicitud','ana.solicitud@ejemplo.invalid','+5493884000000')`,
          [TENANT_A],
        ),
      ),
    ).rejects.toBeTruthy();

    await comoRol(driver, sinRol(TENANT_A), (trx) =>
      trx.query('select registrar_solicitud_matriculacion($1,$2,$3,$4,$5::jsonb)', [
        TENANT_A,
        'Ana Solicitud',
        'ANA.SOLICITUD@EJEMPLO.INVALID',
        '+5493884000000',
        JSON.stringify([{ tipo: 'titulo', detalle: 'Declarado ficticio' }]),
      ]),
    );

    const propias = await comoRol(driver, sinRol(TENANT_A), (trx) =>
      trx.query('select id from solicitudes_matriculacion'),
    );
    expect(propias).toHaveLength(0);

    const internas = await comoRol(driver, presidencia(TENANT_A), (trx) =>
      trx.query<{ email: string; estado: string }>(
        'select email, estado from solicitudes_matriculacion',
      ),
    );
    expect(internas).toEqual([{ email: 'ana.solicitud@ejemplo.invalid', estado: 'nueva' }]);
  });

  it('presidencia y secretaria leen; tesorería no ve solicitudes ni documentos declarados', async () => {
    const sec = await comoRol(driver, secretaria(TENANT_A), (trx) =>
      trx.query('select id from solicitudes_matriculacion'),
    );
    expect(sec.length).toBeGreaterThan(0);
    const docsSec = await comoRol(driver, secretaria(TENANT_A), (trx) =>
      trx.query('select solicitud_id from solicitud_matriculacion_documentos'),
    );
    expect(docsSec.length).toBeGreaterThan(0);

    const tes = await comoRol(driver, tesoreria(TENANT_A), (trx) =>
      trx.query('select id from solicitudes_matriculacion'),
    );
    expect(tes).toHaveLength(0);
    const docsTes = await comoRol(driver, tesoreria(TENANT_A), (trx) =>
      trx.query('select solicitud_id from solicitud_matriculacion_documentos'),
    );
    expect(docsTes).toHaveLength(0);
  });

  it('secretaria puede actualizar la resolución pero no insertar directo', async () => {
    await comoRol(driver, secretaria(TENANT_A), (trx) =>
      trx.query(
        `update solicitudes_matriculacion
         set estado = 'observada', motivo_resolucion = 'Motivo ficticio', resuelta_en = now()`,
      ),
    );
    const filas = await comoRol(driver, secretaria(TENANT_A), (trx) =>
      trx.query<{ estado: string }>('select estado from solicitudes_matriculacion'),
    );
    expect(filas[0].estado).toBe('observada');

    await expect(
      comoRol(driver, secretaria(TENANT_A), (trx) =>
        trx.query(
          `insert into solicitudes_matriculacion(tenant_id,nombre_completo,email,telefono)
           values ($1,'Inserto Directo','directo@ejemplo.invalid','+5493884000000')`,
          [TENANT_A],
        ),
      ),
    ).rejects.toBeTruthy();
  });

  it('el definer rechaza un tenant que no coincide con el schema y el tenant B queda aislado', async () => {
    await expect(
      comoRol(driver, sistema(TENANT_A), (trx) =>
        trx.query('select registrar_solicitud_matriculacion($1,$2,$3,$4,$5::jsonb)', [
          TENANT_B,
          'Cruzado Ejemplo',
          'cruzado@ejemplo.invalid',
          '+5493884000000',
          JSON.stringify([{ tipo: 'titulo' }]),
        ]),
      ),
    ).rejects.toMatchObject({ codigo: '42501' });

    await comoRol(driver, sinRol(TENANT_B), (trx) =>
      trx.query('select registrar_solicitud_matriculacion($1,$2,$3,$4,$5::jsonb)', [
        TENANT_B,
        'Solicitud Tenant B',
        'tenantb@ejemplo.invalid',
        '+5493884000000',
        JSON.stringify([{ tipo: 'titulo' }]),
      ]),
    );
    const enB = await comoRol(driver, presidencia(TENANT_B), (trx) =>
      trx.query<{ nombre_completo: string }>(
        `select nombre_completo from solicitudes_matriculacion`,
      ),
    );
    expect(enB.map((f) => f.nombre_completo)).toEqual(['Solicitud Tenant B']);

    const cruzada = await driver.consultarComoAdministrador<{ cantidad: string }>(
      `select count(*)::text as cantidad from ${SCHEMA_A}.solicitudes_matriculacion
       where email = 'tenantb@ejemplo.invalid'`,
    );
    expect(Number(cruzada[0].cantidad)).toBe(0);
    const bTiene = await driver.consultarComoAdministrador<{ cantidad: string }>(
      `select count(*)::text as cantidad from ${SCHEMA_B}.solicitudes_matriculacion
       where email = 'tenantb@ejemplo.invalid'`,
    );
    expect(Number(bTiene[0].cantidad)).toBe(1);
  });

  it('la validación definer rechaza documentos mal formados antes de escribir', async () => {
    await expect(
      comoRol(driver, sinRol(TENANT_A), (trx) =>
        trx.query('select registrar_solicitud_matriculacion($1,$2,$3,$4,$5::jsonb)', [
          TENANT_A,
          'Documento Malo',
          'documento.malo@ejemplo.invalid',
          '+5493884000000',
          JSON.stringify([]),
        ]),
      ),
    ).rejects.toMatchObject({ codigo: '22023' });
  });
});
