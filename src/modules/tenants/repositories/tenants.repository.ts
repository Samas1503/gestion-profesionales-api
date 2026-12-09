import { Injectable } from '@nestjs/common';
import { Trx } from '../../../database/db-driver';
import { TenantEntity } from '../entities/tenant.entity';
import { FilaTenant, mapearTenant } from '../mappers/tenant.mapper';

@Injectable()
export class TenantsRepository {
  /** Busca el tenant por id; el `tenant_id` va en el WHERE además de la RLS. */
  async buscarPorId(trx: Trx, tenantId: string): Promise<TenantEntity | null> {
    const filas = await trx.query<FilaTenant>(
      'select id, slug, nombre, tipo, zona_horaria from public.tenants where id = $1',
      [tenantId],
    );
    return filas.length ? mapearTenant(filas[0]) : null;
  }
}
