// Utilidades de los tests de RLS: base PGlite migrada y datos ficticios propios,
// más un atajo para correr consultas como app_user con los settings de cada rol.
// ADR 0020: el control plane queda en public.* explícito y las tablas de
// negocio viven en el schema tenant_<slug_seguro>_<uuid12> de cada institución, que acá se
// provisiona con el helper central insertarTenantFicticio.
import { createHash } from 'node:crypto';
import { PgliteDriver } from '../../src/database/drivers/pglite.driver';
import { nombreSchemaTenant } from '../../src/database/provisionamiento/schema-nombre';
import { crearBaseDePrueba, insertarTenantFicticio } from '../helpers/base-de-prueba';

export const TENANT_A = 'aa000000-0000-4000-8000-00000000000a';
export const TENANT_B = 'bb000000-0000-4000-8000-00000000000b';
export const PROF_A1 = 'aa000000-0000-4000-8000-0000000000a1';
export const PROF_A2 = 'aa000000-0000-4000-8000-0000000000a2';
export const PROF_B1 = 'bb000000-0000-4000-8000-0000000000b1';
export const TIPO_TITULO_A = 'aa000000-0000-4000-8000-0000000000c1';
export const USUARIO_PROFESIONAL = 'aa000000-0000-4000-8000-0000000000d1';
export const USUARIO_TESORERIA = 'aa000000-0000-4000-8000-0000000000d2';
export const USUARIO_PRESIDENCIA = 'aa000000-0000-4000-8000-0000000000d3';
export const USUARIO_PACIENTE = 'aa000000-0000-4000-8000-0000000000d4';
export const USUARIO_SECRETARIA = 'aa000000-0000-4000-8000-0000000000d5';
export const DOC_A1_TITULO = 'aa000000-0000-4000-8000-0000000000e1';
export const CONTENIDO_PUBLICADO = 'aa000000-0000-4000-8000-0000000000f1';
export const CONTENIDO_BORRADOR = 'aa000000-0000-4000-8000-0000000000f2';
export const CONTENIDO_TERMINADO = 'aa000000-0000-4000-8000-0000000000f3';
export const CRED_A1 = 'aa000000-0000-4000-8000-0000000000b0';

// Token ficticio de baja entropía: solo existe para ejercitar el ruteo y la
// verificación en tests; nunca es un secreto real.
export const TOKEN_A1 = 'token-ficticio-rls-aaaaaaaaaaaaaaaaaaaaaaaaaaaa';

// Schemas determinísticos del data plane (ADR 0020): tenant_<slug_seguro>_<uuid12>.
export const SCHEMA_A = nombreSchemaTenant(TENANT_A, 'tenant-a');
export const SCHEMA_B = nombreSchemaTenant(TENANT_B, 'tenant-b');

// sha256 hex del token opaco del QR: replica hashTokenVerificacion del módulo
// de credenciales; es el único dato que guarda el índice público de ruteo.
export function hashTokenVerificacion(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export type SettingsRol = {
  tenantId: string | null;
  userId: string | null;
  roles: string[];
  profesionalId?: string | null;
  verEliminados?: boolean;
};

export async function comoRol<T>(
  driver: PgliteDriver,
  settings: SettingsRol,
  fn: (trx: {
    query: <R = Record<string, unknown>>(sql: string, params?: unknown[]) => Promise<R[]>;
  }) => Promise<T>,
): Promise<T> {
  return driver.transaccion(
    {
      tenantId: settings.tenantId,
      userId: settings.userId,
      roles: settings.roles,
      profesionalId: settings.profesionalId ?? null,
      verEliminados: settings.verEliminados,
    },
    fn,
  );
}

async function insertar(driver: PgliteDriver, sql: string, params: unknown[]): Promise<void> {
  await driver.consultarComoAdministrador(sql, params);
}

// Datos ficticios propios de los tests de RLS (no dependen del seed). La
// provisión del schema la hace el helper central: crea tenant_<slug_seguro>_<uuid12>,
// aplica los templates tenant y deja el tenant 'activo'.
export async function crearBaseRls(): Promise<{
  driver: PgliteDriver;
  cerrar: () => Promise<void>;
}> {
  const base = await crearBaseDePrueba();
  const { driver } = base;

  await insertarTenantFicticio(driver, {
    id: TENANT_A,
    slug: 'tenant-a',
    nombre: 'Tenant A ficticio',
  });
  await insertarTenantFicticio(driver, {
    id: TENANT_B,
    slug: 'tenant-b',
    nombre: 'Tenant B ficticio',
  });

  await insertar(
    driver,
    `insert into ${SCHEMA_A}.profesionales (id, tenant_id, user_id, nombre_completo, matricula, estado_habilitacion) values
     ($1, $3, $4, 'Ana Ejemplo', 'MP-0001', 'habilitado'),
     ($2, $3, null, 'Bruno Ejemplo', 'MP-0002', 'no_habilitado')`,
    [PROF_A1, PROF_A2, TENANT_A, USUARIO_PROFESIONAL],
  );

  await insertar(
    driver,
    `insert into ${SCHEMA_B}.profesionales (id, tenant_id, nombre_completo, matricula, estado_habilitacion) values
     ($1, $2, 'Carla Ejemplo', 'MP-0001', 'habilitado')`,
    [PROF_B1, TENANT_B],
  );

  await insertar(
    driver,
    `insert into ${SCHEMA_A}.profesionales_datos_personales (tenant_id, profesional_id, dni, fecha_nacimiento, telefono, email, domicilio) values
     ($1, $2, '00.000.001', '1985-05-15', '+540000000000', 'ana.ejemplo@ejemplo.invalid', 'Calle Ejemplo 123'),
     ($1, $3, '00.000.002', '1986-06-16', '+540000000000', 'bruno.ejemplo@ejemplo.invalid', 'Calle Ejemplo 124')`,
    [TENANT_A, PROF_A1, PROF_A2],
  );

  await insertar(
    driver,
    `insert into ${SCHEMA_A}.tipos_documento (id, tenant_id, codigo, nombre, obligatorio) values
     ($1, $2, 'titulo', 'Título habilitante', true)`,
    [TIPO_TITULO_A, TENANT_A],
  );

  await insertar(
    driver,
    `insert into ${SCHEMA_A}.documentos (id, tenant_id, profesional_id, tipo_documento_id, estado, anio, presentado_en) values
     ($1, $2, $3, $4, 'aprobado', 2025, now())`,
    [DOC_A1_TITULO, TENANT_A, PROF_A1, TIPO_TITULO_A],
  );

  await insertar(
    driver,
    `insert into ${SCHEMA_A}.credenciales (id, tenant_id, profesional_id, token_verificacion) values
     ($1, $2, $3, $4)`,
    [CRED_A1, TENANT_A, PROF_A1, TOKEN_A1],
  );

  // Índice público de ruteo (control plane): hash(token) -> tenant/credencial,
  // igual que lo escribe la emisión real de la credencial.
  await insertar(
    driver,
    `insert into public.ruteo_credenciales (token_hash, tenant_id, credencial_id) values
     ($1, $2, $3)`,
    [hashTokenVerificacion(TOKEN_A1), TENANT_A, CRED_A1],
  );

  await insertar(
    driver,
    `insert into ${SCHEMA_A}.formaciones (tenant_id, profesional_id, tipo, titulo, institucion, anio, documento_id, estado_validacion, validada_en) values
     ($1, $2, 'diploma', 'Podólogo Universitario', 'Universidad Ejemplo', 2015, $3, 'validada', now())`,
    [TENANT_A, PROF_A1, DOC_A1_TITULO],
  );

  await insertar(
    driver,
    `insert into ${SCHEMA_A}.contenidos (id, tenant_id, tipo, titulo, cuerpo, publicado, inicio, fin, abierto_otras_provincias) values
     ($1, $4, 'curso', 'Curso ficticio vigente', null, true, '2027-01-01T09:00:00-03:00', '2027-12-01T18:00:00-03:00', true),
     ($2, $4, 'curso', 'Curso ficticio borrador', null, false, '2027-01-01T09:00:00-03:00', '2027-02-01T18:00:00-03:00', false),
     ($3, $4, 'evento', 'Evento ficticio terminado', null, true, '2019-01-01T09:00:00-03:00', '2019-01-02T18:00:00-03:00', false)`,
    [CONTENIDO_PUBLICADO, CONTENIDO_BORRADOR, CONTENIDO_TERMINADO, TENANT_A],
  );

  return base;
}

export const sistema = (tenantId: string): SettingsRol => ({
  tenantId,
  userId: null,
  roles: ['sistema'],
});
export const presidencia = (tenantId: string): SettingsRol => ({
  tenantId,
  userId: USUARIO_PRESIDENCIA,
  roles: ['presidencia'],
});
export const secretaria = (tenantId: string): SettingsRol => ({
  tenantId,
  userId: USUARIO_SECRETARIA,
  roles: ['secretaria'],
});
export const tesoreria = (tenantId: string): SettingsRol => ({
  tenantId,
  userId: USUARIO_TESORERIA,
  roles: ['tesoreria'],
});
export const paciente = (tenantId: string): SettingsRol => ({
  tenantId,
  userId: USUARIO_PACIENTE,
  roles: ['paciente'],
});
export const profesional = (tenantId: string, profesionalId: string): SettingsRol => ({
  tenantId,
  userId: USUARIO_PROFESIONAL,
  roles: ['profesional'],
  profesionalId,
});
// Bootstrap de sesión (ADR 0020 §7.1): el profesional todavía no tiene
// profesional_id en el contexto; la fila del legajo se resuelve por user_id.
export const profesionalSinLegajoResuelto = (tenantId: string): SettingsRol => ({
  tenantId,
  userId: USUARIO_PROFESIONAL,
  roles: ['profesional'],
  profesionalId: null,
});
export const sinRol = (tenantId: string): SettingsRol => ({
  tenantId,
  userId: USUARIO_PACIENTE,
  roles: [],
});
