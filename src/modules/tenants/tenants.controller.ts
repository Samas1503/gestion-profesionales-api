import { Controller, Get } from '@nestjs/common';
import { TenantsService } from './tenants.service';

@Controller({ path: 'tenants', version: '1' })
export class TenantsController {
  constructor(private readonly service: TenantsService) {}

  @Get()
  ejecutar(): never {
    return this.service.ejecutar();
  }
}
