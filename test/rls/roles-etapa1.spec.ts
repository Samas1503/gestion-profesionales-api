// RLS de la etapa 1: matriz rol × tabla × operación sobre PGlite.
// ADR 0020: las tablas de negocio viven en el schema tenant; dentro de la
// transacción del tenant van sin calificar (las resuelve el search_path).
import { PgliteDriver } from '../../src/database/drivers/pglite.driver';
import { secretoAleatorio } from '../helpers/secretos-de-prueba';
import {
  comoRol,
  crearBaseRls,
  hashTokenVerificacion,
  paciente,
  profesional,
  profesionalSinLegajoResuelto,
  PROF_A1,
  PROF_A2,
  CRED_A1,
  SCHEMA_A,
  sistema,
  TENANT_A,
  tesoreria,
  TIPO_TITULO_A,
  TOKEN_A1,
  USUARIO_PACIENTE,
} from './util-rls';

describe('RLS: roles de la etapa 1', () => {
  let driver: PgliteDriver;
  let cerrar: () => Promise<void>;

  beforeAll(async () => {
    ({ driver, cerrar } = await crearBaseRls());
  });
  afterAll(async () => {
    await cerrar();
  });

  it('tesoreria lee legajos', async () => {
    const filas = await comoRol(driver, tesoreria(TENANT_A), (trx) =>
      trx.query('select id from profesionales'),
    );
    expect(filas.length).toBeGreaterThan(0);
  });

  it('tesoreria lee documentos', async () => {
    const filas = await comoRol(driver, tesoreria(TENANT_A), (trx) =>
      trx.query('select id from documentos'),
    );
    expect(filas.length).toBeGreaterThan(0);
  });

  it('tesoreria no ve credenciales', async () => {
    const filas = await comoRol(driver, tesoreria(TENANT_A), (trx) =>
      trx.query('select id from credenciales'),
    );
    expect(filas).toHaveLength(0);
  });

  it('tesoreria no escribe legajos', async () => {
    await expect(
      comoRol(driver, tesoreria(TENANT_A), (trx) =>
        trx.query(
          `insert into profesionales (tenant_id, nombre_completo, matricula)
           values ($1, 'Nuevo Ejemplo', 'MP-9001')`,
          [TENANT_A],
        ),
      ),
    ).rejects.toMatchObject({ codigo: '42501' });
  });

  it('tesoreria no edita legajos', async () => {
    const filas = await comoRol(driver, tesoreria(TENANT_A), (trx) =>
      trx.query<{ id: string }>(
        `update profesionales set nombre_completo = 'Editado Ejemplo'
         where id = $1 returning id`,
        [PROF_A1],
      ),
    );
    expect(filas).toHaveLength(0);
  });

  it('administrador_institucion lee legajos y credenciales sin heredar escrituras', async () => {
    const settings = { tenantId: TENANT_A, userId: null, roles: ['administrador_institucion'] };

    const legajos = await comoRol(driver, settings, (trx) =>
      trx.query<{ id: string }>('select id from profesionales'),
    );
    expect(new Set(legajos.map((f) => f.id))).toEqual(new Set([PROF_A1, PROF_A2]));

    const credenciales = await comoRol(driver, settings, (trx) =>
      trx.query<{ id: string }>('select id from credenciales'),
    );
    expect(new Set(credenciales.map((c) => c.id))).toEqual(new Set([CRED_A1]));

    const edicion = await comoRol(driver, settings, (trx) =>
      trx.query<{ id: string }>(
        `update profesionales set nombre_completo = 'Editado Ejemplo'
         where id = $1 returning id`,
        [PROF_A1],
      ),
    );
    expect(edicion).toHaveLength(0);

    await expect(
      comoRol(driver, settings, (trx) =>
        trx.query(
          `insert into credenciales (tenant_id, profesional_id, token_verificacion)
           values ($1, $2, 'token-ficticio-admin-eeeeeeeeeeeeeeeeee')`,
          [TENANT_A, PROF_A1],
        ),
      ),
    ).rejects.toMatchObject({ codigo: '42501' });
  });

  it('paciente no ve legajos ni documentos', async () => {
    const legajos = await comoRol(driver, paciente(TENANT_A), (trx) =>
      trx.query('select id from profesionales'),
    );
    const documentos = await comoRol(driver, paciente(TENANT_A), (trx) =>
      trx.query('select id from documentos'),
    );
    expect(legajos).toHaveLength(0);
    expect(documentos).toHaveLength(0);
  });

  it('el profesional ve solo su legajo', async () => {
    const filas = await comoRol(driver, profesional(TENANT_A, PROF_A1), (trx) =>
      trx.query<{ id: string }>('select id from profesionales'),
    );
    expect(filas.map((f) => f.id)).toEqual([PROF_A1]);
    expect(filas.map((f) => f.id)).not.toContain(PROF_A2);
  });

  it('el profesional hace bootstrap de su legajo por user_id sin profesional_id en contexto', async () => {
    // ADR 0020 §7.1: las membresías del control plane ya no resuelven
    // profesional_id. La política admite la fila cuyo user_id coincide con el
    // usuario de la transacción mientras el contexto no trae profesional_id.
    const filas = await comoRol(driver, profesionalSinLegajoResuelto(TENANT_A), (trx) =>
      trx.query<{ id: string }>('select id from profesionales'),
    );
    expect(filas.map((f) => f.id)).toEqual([PROF_A1]);
  });

  it('el profesional sin legajo vinculado no ve ningún legajo por user_id', async () => {
    // user_id sin fila de legajo: no hay bootstrap posible.
    const filas = await comoRol(
      driver,
      { tenantId: TENANT_A, userId: USUARIO_PACIENTE, roles: ['profesional'] },
      (trx) => trx.query<{ id: string }>('select id from profesionales'),
    );
    expect(filas).toHaveLength(0);
  });

  it('el profesional ve solo sus documentos y su credencial', async () => {
    const documentos = await comoRol(driver, profesional(TENANT_A, PROF_A1), (trx) =>
      trx.query<{ profesional_id: string }>('select profesional_id from documentos'),
    );
    expect(documentos.length).toBeGreaterThan(0);
    expect(new Set(documentos.map((d) => d.profesional_id))).toEqual(new Set([PROF_A1]));
    const credenciales = await comoRol(driver, profesional(TENANT_A, PROF_A1), (trx) =>
      trx.query<{ profesional_id: string }>('select profesional_id from credenciales'),
    );
    expect(credenciales.length).toBeGreaterThan(0);
    expect(new Set(credenciales.map((c) => c.profesional_id))).toEqual(new Set([PROF_A1]));
  });

  it('el profesional no escribe su legajo', async () => {
    const filas = await comoRol(driver, profesional(TENANT_A, PROF_A1), (trx) =>
      trx.query<{ id: string }>(
        `update profesionales set nombre_completo = 'Editado Ejemplo'
         where id = $1 returning id`,
        [PROF_A1],
      ),
    );
    expect(filas).toHaveLength(0);
  });

  it('una segunda credencial vigente viola el índice único (23505)', async () => {
    await expect(
      comoRol(driver, sistema(TENANT_A), (trx) =>
        trx.query(
          `insert into credenciales (tenant_id, profesional_id, token_verificacion)
           values ($1, $2, $3)`,
          [TENANT_A, PROF_A1, secretoAleatorio()],
        ),
      ),
    ).rejects.toMatchObject({ codigo: '23505' });
  });

  it('una credencial revocada no bloquea emitir otra', async () => {
    await comoRol(driver, sistema(TENANT_A), (trx) =>
      trx.query(
        `insert into credenciales (tenant_id, profesional_id, token_verificacion, revocada_en)
         values ($1, $2, 'token-revocado-ficticio-cccccccccccccccccc', now())`,
        [TENANT_A, PROF_A2],
      ),
    );
    await comoRol(driver, sistema(TENANT_A), (trx) =>
      trx.query(
        `insert into credenciales (tenant_id, profesional_id, token_verificacion)
         values ($1, $2, 'token-vigente-ficticio-ddddddddddddddddddddd')`,
        [TENANT_A, PROF_A2],
      ),
    );
  });

  it('un documento presentado repetido viola el índice único (23505)', async () => {
    await expect(
      comoRol(driver, sistema(TENANT_A), (trx) =>
        trx.query(
          `insert into documentos (tenant_id, profesional_id, tipo_documento_id, estado, anio, presentado_en)
           values ($1, $2, $3, 'presentado', 2025, now())`,
          [TENANT_A, PROF_A1, TIPO_TITULO_A],
        ),
      ),
    ).rejects.toMatchObject({ codigo: '23505' });
  });

  it('padron_publico devuelve solo su whitelist de columnas y solo habilitados', async () => {
    const filas = await driver.consultarComoAdministrador<Record<string, unknown>>(
      `select * from ${SCHEMA_A}.padron_publico($1)`,
      [TENANT_A],
    );
    expect(filas.length).toBeGreaterThan(0);
    for (const fila of filas) {
      expect(Object.keys(fila).sort()).toEqual(['localidad', 'matricula', 'nombre_completo']);
    }
    const matriculas = filas.map((f) => f['matricula']);
    expect(matriculas).toContain('MP-0001');
    // PROF_A2 está no_habilitado: no aparece en el padrón.
    expect(filas.map((f) => f['nombre_completo'])).not.toContain('Bruno Ejemplo');
  });

  it('el padrón ordena por nombre_completo', async () => {
    const filas = await driver.consultarComoAdministrador<{ nombre_completo: string }>(
      `select * from ${SCHEMA_A}.padron_publico($1)`,
      [TENANT_A],
    );
    const nombres = filas.map((f) => f.nombre_completo);
    expect(nombres).toEqual([...nombres].sort((a, b) => a.localeCompare(b, 'es')));
  });

  it('el índice de ruteo resuelve el tenant por hash y la verificación devuelve lo público', async () => {
    // Flujo real del QR: runSinTenant consulta el índice opaco
    // public.ruteo_credenciales y recién entonces verificar_credencial corre
    // dentro del schema tenant encontrado.
    const ruteo = await comoRol(driver, { tenantId: null, userId: null, roles: [] }, (trx) =>
      trx.query<{ tenant_id: string }>(
        `select tenant_id from public.ruteo_credenciales
           where token_hash = $1 and revocado_en is null`,
        [hashTokenVerificacion(TOKEN_A1)],
      ),
    );
    expect(ruteo.map((r) => r.tenant_id)).toEqual([TENANT_A]);
    const filas = await comoRol(driver, { tenantId: TENANT_A, userId: null, roles: [] }, (trx) =>
      trx.query<{ nombre_completo: string; matricula: string; habilitado: boolean }>(
        'select * from verificar_credencial($1)',
        [TOKEN_A1],
      ),
    );
    expect(filas).toHaveLength(1);
    expect(filas[0]).toMatchObject({
      nombre_completo: 'Ana Ejemplo',
      matricula: 'MP-0001',
      habilitado: true,
    });
  });
});
