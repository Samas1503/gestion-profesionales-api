import { AsyncLocalStorage } from 'node:async_hooks';
import { Rol } from '../../modules/auth/roles';
import { ErrorDeDominio } from '../errors/error-de-dominio';
export type Sesion = {
  userId: string;
  tenant: { id: string; slug: string; nombre: string };
  roles: Rol[];
  profesionalId: string | null;
};
export type ContextoRequest = { requestId: string; sesion?: Sesion };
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
