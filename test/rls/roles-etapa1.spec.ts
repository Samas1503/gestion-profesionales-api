// RLS de la etapa 1: matriz rol × tabla × operación sobre PGlite.
import { PgliteDriver } from '../../src/database/drivers/pglite.driver';
import { secretoAleatorio } from '../helpers/secretos-de-prueba';
import {
  comoRol,
  crearBaseRls,
  paciente,
  profesional,
  PROF_A1,
  PROF_A2,
  sistema,
  TENANT_A,
  tesoreria,
  TIPO_TITULO_A,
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
      trx.query('select id from public.profesionales'),
    );
    expect(filas.length).toBeGreaterThan(0);
  });

  it('tesoreria lee documentos', async () => {
    const filas = await comoRol(driver, tesoreria(TENANT_A), (trx) =>
      trx.query('select id from public.documentos'),
    );
    expect(filas.length).toBeGreaterThan(0);
  });

  it('tesoreria no ve credenciales', async () => {
    const filas = await comoRol(driver, tesoreria(TENANT_A), (trx) =>
      trx.query('select id from public.credenciales'),
    );
    expect(filas).toHaveLength(0);
  });

  it('tesoreria no escribe legajos', async () => {
    await expect(
      comoRol(driver, tesoreria(TENANT_A), (trx) =>
        trx.query(
          `insert into public.profesionales (tenant_id, nombre_completo, matricula)
           values ($1, 'Nuevo Ejemplo', 'MP-9001')`,
          [TENANT_A],
        ),
      ),
    ).rejects.toMatchObject({ codigo: '42501' });
  });

  it('tesoreria no edita legajos', async () => {
    const filas = await comoRol(driver, tesoreria(TENANT_A), (trx) =>
      trx.query<{ id: string }>(
        `update public.profesionales set nombre_completo = 'Editado Ejemplo'
         where id = $1 returning id`,
        [PROF_A1],
      ),
    );
    expect(filas).toHaveLength(0);
  });

  it('paciente no ve legajos ni documentos', async () => {
    const legajos = await comoRol(driver, paciente(TENANT_A), (trx) =>
      trx.query('select id from public.profesionales'),
    );
    const documentos = await comoRol(driver, paciente(TENANT_A), (trx) =>
      trx.query('select id from public.documentos'),
    );
    expect(legajos).toHaveLength(0);
    expect(documentos).toHaveLength(0);
  });

  it('el profesional ve solo su legajo', async () => {
    const filas = await comoRol(driver, profesional(TENANT_A, PROF_A1), (trx) =>
      trx.query<{ id: string }>('select id from public.profesionales'),
    );
    expect(filas.map((f) => f.id)).toEqual([PROF_A1]);
    expect(filas.map((f) => f.id)).not.toContain(PROF_A2);
  });

  it('el profesional ve solo sus documentos y su credencial', async () => {
    const documentos = await comoRol(driver, profesional(TENANT_A, PROF_A1), (trx) =>
      trx.query<{ profesional_id: string }>('select profesional_id from public.documentos'),
    );
    expect(documentos.length).toBeGreaterThan(0);
    expect(new Set(documentos.map((d) => d.profesional_id))).toEqual(new Set([PROF_A1]));
    const credenciales = await comoRol(driver, profesional(TENANT_A, PROF_A1), (trx) =>
      trx.query<{ profesional_id: string }>('select profesional_id from public.credenciales'),
    );
    expect(credenciales.length).toBeGreaterThan(0);
    expect(new Set(credenciales.map((c) => c.profesional_id))).toEqual(new Set([PROF_A1]));
  });

  it('el profesional no escribe su legajo', async () => {
    const filas = await comoRol(driver, profesional(TENANT_A, PROF_A1), (trx) =>
      trx.query<{ id: string }>(
        `update public.profesionales set nombre_completo = 'Editado Ejemplo'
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
          `insert into public.credenciales (tenant_id, profesional_id, token_verificacion)
           values ($1, $2, $3)`,
          [TENANT_A, PROF_A1, secretoAleatorio()],
        ),
      ),
    ).rejects.toMatchObject({ codigo: '23505' });
  });

  it('una credencial revocada no bloquea emitir otra', async () => {
    await comoRol(driver, sistema(TENANT_A), (trx) =>
      trx.query(
        `insert into public.credenciales (tenant_id, profesional_id, token_verificacion, revocada_en)
         values ($1, $2, 'token-revocado-ficticio-cccccccccccccccccc', now())`,
        [TENANT_A, PROF_A2],
      ),
    );
    await comoRol(driver, sistema(TENANT_A), (trx) =>
      trx.query(
        `insert into public.credenciales (tenant_id, profesional_id, token_verificacion)
         values ($1, $2, 'token-vigente-ficticio-ddddddddddddddddddddd')`,
        [TENANT_A, PROF_A2],
      ),
    );
  });

  it('un documento presentado repetido viola el índice único (23505)', async () => {
    await expect(
      comoRol(driver, sistema(TENANT_A), (trx) =>
        trx.query(
          `insert into public.documentos (tenant_id, profesional_id, tipo_documento_id, estado, anio, presentado_en)
           values ($1, $2, $3, 'presentado', 2025, now())`,
          [TENANT_A, PROF_A1, TIPO_TITULO_A],
        ),
      ),
    ).rejects.toMatchObject({ codigo: '23505' });
  });

  it('padron_publico devuelve solo dos columnas y solo habilitados', async () => {
    const filas = await driver.consultarComoAdministrador<Record<string, unknown>>(
      'select * from app.padron_publico($1)',
      [TENANT_A],
    );
    expect(filas.length).toBeGreaterThan(0);
    for (const fila of filas) {
      expect(Object.keys(fila).sort()).toEqual(['matricula', 'nombre_completo']);
    }
    const matriculas = filas.map((f) => f['matricula']);
    expect(matriculas).toContain('MP-0001');
    // PROF_A2 está no_habilitado: no aparece en el padrón.
    expect(filas.map((f) => f['nombre_completo'])).not.toContain('Bruno Ejemplo');
  });

  it('el padrón ordena por nombre_completo', async () => {
    const filas = await driver.consultarComoAdministrador<{ nombre_completo: string }>(
      'select * from app.padron_publico($1)',
      [TENANT_A],
    );
    const nombres = filas.map((f) => f.nombre_completo);
    expect(nombres).toEqual([...nombres].sort((a, b) => a.localeCompare(b, 'es')));
  });
});
