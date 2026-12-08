import { Controller, Get, VERSION_NEUTRAL } from '@nestjs/common';

export type HealthResponse = {
  status: 'ok';
  service: 'gestion-profesionales-api';
};

@Controller({ path: 'health', version: VERSION_NEUTRAL })
export class HealthController {
  @Get()
  getHealth(): HealthResponse {
    return { status: 'ok', service: 'gestion-profesionales-api' };
  }
}
