import { AuditoriaService } from '../../auditoria/auditoria.service';

export type AccionEventoAuth =
  | 'auth.login'
  | 'auth.login_fallido'
  | 'auth.logout'
  | 'auth.password_cambiada'
  | 'auth.password_inicial_mantenida';

type ConEventosAuth = {
  registrarEventoAuth?: (
    accion: AccionEventoAuth,
    detalle?: Record<string, unknown>,
  ) => Promise<void>;
};

/**
 * Registra un evento de autenticación en la auditoría global.
 * TODO(WI-T): `AuditoriaService.registrarEventoAuth` lo implementa WI-T en paralelo;
 * hasta que exista, la acción no queda auditada. Pedido al integrador: revisar
 * que el método exista y quitar esta indirección.
 */
export async function registrarEventoAuthSiExiste(
  auditoria: AuditoriaService,
  accion: AccionEventoAuth,
  detalle?: Record<string, unknown>,
): Promise<void> {
  const conEventos = auditoria as AuditoriaService & ConEventosAuth;
  if (typeof conEventos.registrarEventoAuth === 'function') {
    await conEventos.registrarEventoAuth(accion, detalle);
  }
}
