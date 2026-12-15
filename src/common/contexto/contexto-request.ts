import { AsyncLocalStorage } from 'node:async_hooks';
import { Rol } from '../../modules/auth/roles';
import { IdentidadExterna } from '../../modules/auth/drivers/auth-driver';
import { ErrorDeDominio } from '../errors/error-de-dominio';
export type Sesion = {
  userId: string;
  tenant: { id: string; slug: string; nombre: string };
  roles: Rol[];
  profesionalId: string | null;
  /** Permisos efectivos de los roles de la sesión (WI-U). */
  permisos?: { codigo: string; alcance: 'si' | 'propio' }[];
};
export type ContextoRequest = {
  requestId: string;
  sesion?: Sesion;
  /** userId verificado sin membresía, solo en rutas @SoloAutenticado() (registro/primer ingreso). */
  userIdAutenticado?: string;
  /** Claims mínimos de identidad externa ya verificados por el AuthDriver. */
  identidadAutenticada?: IdentidadExterna;
  /** IP de cliente según TRUST_PROXY (req.ip) y user agent, para auditoría. */
  ip?: string;
  userAgent?: string;
};
const storage = new AsyncLocalStorage<ContextoRequest>();
export const contextoRequest = {
  run<T>(ctx: ContextoRequest, fn: () => T): T {
    return storage.run(ctx, fn);
  },
  obtener(): ContextoRequest | undefined {
    return storage.getStore();
  },
  requerirSesion(): Sesion {
    const s = storage.getStore()?.sesion;
    if (!s) throw new ErrorDeDominio('NO_AUTENTICADO');
    return s;
  },
};
