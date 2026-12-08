import { Controller, Get } from '@nestjs/common';
import { ProfesionalesService } from './profesionales.service';

@Controller({ path: 'profesionales', version: '1' })
export class ProfesionalesController {
  constructor(private readonly service: ProfesionalesService) {}

  @Get()
  ejecutar(): never {
    return this.service.ejecutar();
  }
}
