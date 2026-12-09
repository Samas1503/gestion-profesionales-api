import { Controller, Get, VERSION_NEUTRAL } from '@nestjs/common';
import { Publico } from '../common/decorators/publico.decorator';

export type HealthResponse = {
  status: 'ok';
  service: 'gestion-profesionales-api';
};

@Controller({ path: 'health', version: VERSION_NEUTRAL })
export class HealthController {
  @Publico()
  @Get()
  getHealth(): HealthResponse {
    return { status: 'ok', service: 'gestion-profesionales-api' };
  }
}
