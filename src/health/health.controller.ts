import { Controller, Get, Inject, VERSION_NEUTRAL } from '@nestjs/common';
import { ApiOperation } from '@nestjs/swagger';
import { Publico } from '../common/decorators/publico.decorator';
import { Limite } from '../common/decorators/limite.decorator';
import { ErrorDeDominio } from '../common/errors/error-de-dominio';
import { DB_DRIVER, DbDriver } from '../database/db-driver';

export type HealthResponse = {
  status: 'ok';
  service: 'gestion-profesionales-api';
};

export type ReadinessResponse = {
  status: 'ready';
};

const TIMEOUT_READINESS_MS = 2000;

@Controller({ path: 'health', version: VERSION_NEUTRAL })
export class HealthController {
  constructor(@Inject(DB_DRIVER) private readonly driver?: DbDriver) {}

  @Publico()
  @Limite('publico')
  @Get()
  @ApiOperation({ operationId: 'getHealth', summary: 'Liveness sin base de datos' })
  getHealth(): HealthResponse {
    return { status: 'ok', service: 'gestion-profesionales-api' };
  }

  @Publico()
  @Limite('publico')
  @Get('ready')
  @ApiOperation({ operationId: 'getReadiness', summary: 'Readiness: SELECT 1 con timeout de 2 s' })
  async getReadiness(): Promise<ReadinessResponse> {
    // RN-0.28: SELECT 1 con timeout de 2 segundos; si no responde, 503 SERVICIO_NO_DISPONIBLE.
    const consulta = this.driver
      ? this.driver.transaccion(
          { tenantId: null, userId: null, roles: [], profesionalId: null },
          async (trx) => trx.query('SELECT 1'),
        )
      : Promise.reject(new Error('Sin driver'));
    const timeout = new Promise<never>((_res, rechazar) =>
      setTimeout(() => rechazar(new Error('timeout')), TIMEOUT_READINESS_MS),
    );
    try {
      await Promise.race([consulta, timeout]);
    } catch {
      throw new ErrorDeDominio('SERVICIO_NO_DISPONIBLE');
    }
    return { status: 'ready' };
  }
}
