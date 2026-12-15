/**
 * Mapeo del cargo de la comisión directiva al rol de la matriz.
 * Función pura para probarla en unit tests.
 *
 * Reglas (orden del responsable del 2026-12-14):
 * - presidencia, secretaría y tesorería mapean a su rol homónimo.
 * - vicepresidencia no existe como rol en la matriz: va como profesional con
 *   el cargo guardado en el legajo (pregunta abierta para el PR).
 * - Tribunal de ética, revisora de cuentas, vocales y cualquier otro cargo:
 *   rol profesional con el cargo guardado. No se inventan permisos nuevos.
 */
import { sinTildes } from '../../modules/auth/services/identificadores';

export type RolDeMiembro = 'presidencia' | 'secretaria' | 'tesoreria' | 'profesional';

export function normalizarCargo(cargo: string): string {
  return sinTildes(cargo).toLowerCase().trim().replace(/\s+/g, ' ');
}

export function rolPorCargo(cargoCrudo: string): RolDeMiembro {
  const cargo = normalizarCargo(cargoCrudo);
  if (!cargo) return 'profesional';
  // La vicepresidencia contiene «presidente/a»: se evalúa antes y cae al
  // rol profesional porque no existe rol propio en la matriz.
  if (/\bvice\b/.test(cargo)) return 'profesional';
  if (/^(presidente|presidenta|presidencia)\b/.test(cargo)) return 'presidencia';
  if (/^(secretario|secretaria)\b/.test(cargo)) return 'secretaria';
  if (/^(tesorero|tesorera)\b/.test(cargo)) return 'tesoreria';
  return 'profesional';
}
