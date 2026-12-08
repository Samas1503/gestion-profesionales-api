import { Controller, Get } from '@nestjs/common';
import { ContenidosService } from './contenidos.service';

@Controller({ path: 'contenidos', version: '1' })
export class ContenidosController {
  constructor(private readonly service: ContenidosService) {}

  @Get()
  ejecutar(): never {
    return this.service.ejecutar();
  }
}
