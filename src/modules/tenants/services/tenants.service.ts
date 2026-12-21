import { Injectable } from '@nestjs/common';
import { TransactionRunner } from '../../../database/transaction-runner';
import { contextoRequest } from '../../../common/contexto/contexto-request';
import { ErrorDeDominio } from '../../../common/errors/error-de-dominio';
import { TenantsRepository } from '../repositories/tenants.repository';
import { TenantDto } from '../dto/tenant.dto';

@Injectable()
export class TenantsService {
  constructor(
    private readonly runner: TransactionRunner,
    private readonly repo: TenantsRepository,
  ) {}

  /** Tenant de la sesión actual, leído dentro de la transacción del tenant. */
  async actual(): Promise<TenantDto> {
    const sesion = contextoRequest.requerirSesion();
    const tenant = await this.runner.runEnTenant((trx) =>
      this.repo.buscarPorId(trx, sesion.tenant.id),
    );
    if (!tenant) throw new ErrorDeDominio('NO_ENCONTRADO');
    return tenant;
  }
}
