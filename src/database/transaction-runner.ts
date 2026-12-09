import { Inject, Injectable } from '@nestjs/common';
import { DB_DRIVER, DbDriver, Trx } from './db-driver';
import { contextoRequest } from '../common/contexto/contexto-request';
@Injectable()
export class TransactionRunner {
  constructor(@Inject(DB_DRIVER) private readonly driver: DbDriver) {}
  runEnTenant<T>(fn: (trx: Trx) => Promise<T>, opciones: { verEliminados?: boolean } = {}) {
    const s = contextoRequest.requerirSesion();
    return this.driver.transaccion(
      {
        tenantId: s.tenant.id,
        userId: s.userId,
        roles: s.roles,
        profesionalId: s.profesionalId,
        verEliminados: opciones.verEliminados ?? false,
      },
      fn,
    );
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
    return this.driver.transaccion(
      {
        tenantId,
        userId: null,
        roles: ['sistema'],
        profesionalId: null,
        verEliminados: opciones.verEliminados ?? false,
      },
      fn,
    );
  }
}
