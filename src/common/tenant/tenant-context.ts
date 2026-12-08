import { AsyncLocalStorage } from 'node:async_hooks';

export type TenantContextState = {
  tenantId: string;
  userId?: string;
  profesionalId?: string;
  roles: readonly string[];
};

const storage = new AsyncLocalStorage<TenantContextState>();

export const tenantContext = {
  run<T>(state: TenantContextState, fn: () => T): T {
    return storage.run(state, fn);
  },
  get(): TenantContextState | undefined {
    return storage.getStore();
  },
  requireTenantId(): string {
    const tenantId = storage.getStore()?.tenantId;
    if (!tenantId) {
      throw new Error('Falta el tenant en el contexto de la request');
    }
    return tenantId;
  },
};
