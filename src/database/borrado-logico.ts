import { ErrorDeDominio } from '../common/errors/error-de-dominio';
import { Trx } from './db-driver';

/**
 * Lista blanca cerrada de tablas con borrado lógico.
 * Nunca sale de la entrada del usuario: solo el código del dominio elige la tabla.
 */
export const TABLAS_CON_BORRADO_LOGICO = [
  'tenants',
  'membresias',
  'profesionales',
  'tipos_documento',
  'documentos',
  'credenciales',
  'contenidos',
  'pacientes',
  'formaciones',
  'profesionales_datos_personales',
  'historias_clinicas',
  'entradas_historia',
  'fichas_graficas',
  'movimientos',
  'cuotas',
  'horarios',
  'bloqueos',
  'turnos',
  'notificaciones',
  'ocupaciones_agenda',
] as const;

export type TablaConBorradoLogico = (typeof TABLAS_CON_BORRADO_LOGICO)[number];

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
  const vigente = await trx.query<{ id: string }>(
    `SELECT id FROM public.${p.tabla} WHERE tenant_id = $1 AND id = $2 AND eliminado_en IS NULL FOR UPDATE`,
    [p.tenantId, p.id],
  );
  if (vigente.length === 0) {
    throw new ErrorDeDominio('NO_ENCONTRADO', `No existe la fila vigente en ${p.tabla}`);
  }
  // Sin RETURNING a propósito: la política de vigentes no admitiría la fila resultante.
  await trx.query(
    `UPDATE public.${p.tabla}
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
  const filas = await trx.query<{ id: string; eliminado_en: string | null }>(
    `SELECT id, eliminado_en FROM public.${p.tabla} WHERE tenant_id = $1 AND id = $2 FOR UPDATE`,
    [p.tenantId, p.id],
  );
  if (filas.length === 0) {
    throw new ErrorDeDominio('NO_ENCONTRADO', `No existe la fila en ${p.tabla}`);
  }
  if (filas[0].eliminado_en === null) {
    throw new ErrorDeDominio('NO_ESTA_ELIMINADO', 'La fila no está eliminada');
  }
  await trx.query(
    `UPDATE public.${p.tabla}
     SET eliminado_en = NULL, eliminado_por = NULL, motivo_eliminacion = NULL
     WHERE tenant_id = $1 AND id = $2`,
    [p.tenantId, p.id],
  );
}
