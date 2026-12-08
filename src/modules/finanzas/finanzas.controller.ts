import { Controller, Get } from '@nestjs/common';
import { FinanzasService } from './finanzas.service';

@Controller({ path: 'finanzas/movimientos', version: '1' })
export class FinanzasController {
  constructor(private readonly service: FinanzasService) {}

  @Get()
  ejecutar(): never {
    return this.service.ejecutar();
  }
}
