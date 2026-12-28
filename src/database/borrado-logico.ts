import { ErrorDeDominio } from '../common/errors/error-de-dominio';
import { Trx } from './db-driver';

/**
 * Tablas tenant con borrado lógico (data plane). Se resuelven por el
 * search_path que fija la transacción del tenant: van sin calificar.
 * Solo el alcance implementado: las tablas de etapas futuras (agenda,
 * historia clínica, finanzas) no existen en el template del schema tenant.
 */
export const TABLAS_TENANT_CON_BORRADO_LOGICO = [
  'profesionales',
  'profesionales_datos_personales',
  'formaciones',
  'tipos_documento',
  'documentos',
  'credenciales',
  'contenidos',
  'disertantes',
  'sugerencias',
] as const;

/**
 * Tablas del control plane con borrado lógico. Pueden tocarse en
 * transacciones sin schema tenant, así que van calificadas con `public.`.
 */
export const TABLAS_CONTROL_PLANE_CON_BORRADO_LOGICO = ['tenants', 'membresias'] as const;

/**
 * Lista blanca cerrada de tablas con borrado lógico.
 * Nunca sale de la entrada del usuario: solo el código del dominio elige la tabla.
 */
export const TABLAS_CON_BORRADO_LOGICO = [
  ...TABLAS_TENANT_CON_BORRADO_LOGICO,
  ...TABLAS_CONTROL_PLANE_CON_BORRADO_LOGICO,
] as const;

export type TablaConBorradoLogico = (typeof TABLAS_CON_BORRADO_LOGICO)[number];

const CONTROL_PLANE: ReadonlySet<string> = new Set(TABLAS_CONTROL_PLANE_CON_BORRADO_LOGICO);

/**
 * Nombre SQL de la tabla: las tenant quedan sin calificar para que las
 * resuelva el search_path del schema tenant; las del control plane se
 * califican con `public.` porque esas operaciones pueden correr sin schema
 * tenant en la transacción.
 */
function nombreTablaSql(tabla: TablaConBorradoLogico): string {
  return CONTROL_PLANE.has(tabla) ? `public.${tabla}` : tabla;
}

/**
 * Borrado lógico de una fila vigente del tenant.
 *
 * DEBE correr dentro de una transacción abierta con `verEliminados: true`
 * (`TransactionRunner.runEnTenant(fn, { verEliminados: true })` o `runSistema`):
 * PostgreSQL aplica la política de vigentes al valor nuevo de la fila y, sin el
 * setting, el UPDATE falla con «new row violates row-level security policy»
 * (verificado en el spike de PGlite).
 *
 * Lanza ErrorDeDominio('NO_ENCONTRADO') si la fila no existe, es de otro tenant
 * o ya está eliminada.
 */
export async function borrarLogico(
  trx: Trx,
  p: {
    tabla: TablaConBorradoLogico;
    id: string;
    tenantId: string;
    motivo?: string;
    userId: string | null;
  },
): Promise<void> {
  const tabla = nombreTablaSql(p.tabla);
  const vigente = await trx.query<{ id: string }>(
    `SELECT id FROM ${tabla} WHERE tenant_id = $1 AND id = $2 AND eliminado_en IS NULL FOR UPDATE`,
    [p.tenantId, p.id],
  );
  if (vigente.length === 0) {
    throw new ErrorDeDominio('NO_ENCONTRADO', `No existe la fila vigente en ${p.tabla}`);
  }
  // Sin RETURNING a propósito: la política de vigentes no admitiría la fila resultante.
  await trx.query(
    `UPDATE ${tabla}
     SET eliminado_en = now(), eliminado_por = $3, motivo_eliminacion = $4
     WHERE tenant_id = $1 AND id = $2`,
    [p.tenantId, p.id, p.userId, p.motivo ?? null],
  );
}

/**
 * Restaura una fila eliminada lógicamente.
 *
 * Al igual que {@link borrarLogico}, DEBE correr en una transacción con
 * `verEliminados: true`: sin el setting la fila borrada ni siquiera es visible
 * para la política de vigentes.
 *
 * Lanza ErrorDeDominio('NO_ENCONTRADO') si la fila no existe en el tenant y
 * ErrorDeDominio('NO_ESTA_ELIMINADO') si existe pero está vigente.
 */
export async function restaurar(
  trx: Trx,
  p: { tabla: TablaConBorradoLogico; id: string; tenantId: string },
): Promise<void> {
  const tabla = nombreTablaSql(p.tabla);
  const filas = await trx.query<{ id: string; eliminado_en: string | null }>(
    `SELECT id, eliminado_en FROM ${tabla} WHERE tenant_id = $1 AND id = $2 FOR UPDATE`,
    [p.tenantId, p.id],
  );
  if (filas.length === 0) {
    throw new ErrorDeDominio('NO_ENCONTRADO', `No existe la fila en ${p.tabla}`);
  }
  if (filas[0].eliminado_en === null) {
    throw new ErrorDeDominio('NO_ESTA_ELIMINADO', 'La fila no está eliminada');
  }
  await trx.query(
    `UPDATE ${tabla}
     SET eliminado_en = NULL, eliminado_por = NULL, motivo_eliminacion = NULL
     WHERE tenant_id = $1 AND id = $2`,
    [p.tenantId, p.id],
  );
}
