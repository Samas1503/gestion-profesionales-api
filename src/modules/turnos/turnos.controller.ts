import { Controller, Get } from '@nestjs/common';
import { TurnosService } from './turnos.service';

@Controller({ path: 'turnos', version: '1' })
export class TurnosController {
  constructor(private readonly service: TurnosService) {}

  @Get()
  ejecutar(): never {
    return this.service.ejecutar();
  }
}
