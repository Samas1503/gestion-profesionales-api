import { Trx } from '../../../database/db-driver';
import { AuditoriaService } from '../../auditoria/auditoria.service';
import { ProfesionalesRepository } from '../repositories/profesionales.repository';

function emailPrecarga(email: string | null | undefined): string | null {
  const normalizado = email?.trim().toLowerCase() ?? '';
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizado) ? normalizado : null;
}

/**
 * ADR 0023: deja una única precarga pendiente por legajo habilitado. Si el
 * legajo todavía no alcanzó ese estado es no-op; si la precarga está pendiente,
 * una corrección autorizada del email actualiza el dato sin relanzar ni
 * reemplazar una vinculación ya completada.
 */
export async function asegurarPrecargaCuentaEnTrx(e: {
  trx: Trx;
  repo: ProfesionalesRepository;
  auditoria: AuditoriaService;
  tenantId: string;
  profesionalId: string;
}): Promise<void> {
  const profesional = await e.repo.obtenerPorId(e.trx, e.tenantId, e.profesionalId);
  if (profesional?.estadoHabilitacion !== 'habilitado') return;
  const datosPersonales = await e.repo.obtenerDatosPersonales(e.trx, e.tenantId, e.profesionalId);
  const email = emailPrecarga(datosPersonales?.email);
  const existente = await e.repo.precargaCuentaPorProfesional(e.trx, e.tenantId, e.profesionalId);
  if (!existente) {
    await e.repo.insertarPrecargaCuenta(e.trx, e.tenantId, e.profesionalId, email);
    await e.auditoria.registrar(e.trx, {
      accion: 'usuario.generar_automatico',
      recursoTipo: 'profesional',
      recursoId: e.profesionalId,
      detalle: { resultado: 'precarga_pendiente' },
    });
    return;
  }
  if (existente.estado === 'pendiente' && existente.email !== email) {
    await e.repo.actualizarEmailPrecargaPendiente(e.trx, e.tenantId, e.profesionalId, email);
    await e.auditoria.registrar(e.trx, {
      accion: 'usuario.generar_automatico',
      recursoTipo: 'profesional',
      recursoId: e.profesionalId,
      detalle: { resultado: 'precarga_actualizada' },
    });
  }
}
