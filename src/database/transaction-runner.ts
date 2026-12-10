import { Inject, Injectable } from '@nestjs/common';
import { DB_DRIVER, DbDriver, Trx } from './db-driver';
import { contextoRequest } from '../common/contexto/contexto-request';

export type OpcionesRunEnTenantId = {
  userId?: string | null;
  roles?: readonly string[];
  profesionalId?: string | null;
  verEliminados?: boolean;
};

@Injectable()
export class TransactionRunner {
  constructor(@Inject(DB_DRIVER) private readonly driver: DbDriver) {}

  runEnTenant<T>(fn: (trx: Trx) => Promise<T>, opciones: { verEliminados?: boolean } = {}) {
    const s = contextoRequest.requerirSesion();
    return this.runEnTenantId(s.tenant.id, fn, {
      userId: s.userId,
      roles: s.roles,
      profesionalId: s.profesionalId,
      verEliminados: opciones.verEliminados,
    });
  }

  runSinTenant<T>(fn: (trx: Trx) => Promise<T>) {
    return this.driver.transaccion(
      { tenantId: null, userId: null, roles: [], profesionalId: null },
      fn,
    );
  }

  runSistema<T>(
    tenantId: string,
    fn: (trx: Trx) => Promise<T>,
    opciones: { verEliminados?: boolean } = {},
  ) {
    return this.runEnTenantId(tenantId, fn, {
      roles: ['sistema'],
      verEliminados: opciones.verEliminados,
    });
  }

  /**
   * Corre una transacción en el schema del tenant sin requerir sesión en el
   * contexto (flujos públicos/pre-sesión). El driver resuelve el schema desde
   * public.tenants: el tenantId viene resuelto en el servidor, nunca del
   * cliente como schema.
   */
  runEnTenantId<T>(
    tenantId: string,
    fn: (trx: Trx) => Promise<T>,
    opciones: OpcionesRunEnTenantId = {},
  ) {
    return this.driver.transaccion(
      {
        tenantId,
        userId: opciones.userId ?? null,
        roles: opciones.roles ?? [],
        profesionalId: opciones.profesionalId ?? null,
        verEliminados: opciones.verEliminados ?? false,
      },
      fn,
    );
  }
}
