import { Controller, Get } from '@nestjs/common';
import { HistoriaClinicaService } from './historia-clinica.service';

@Controller({ path: 'historias-clinicas', version: '1' })
export class HistoriaClinicaController {
  constructor(private readonly service: HistoriaClinicaService) {}

  @Get()
  ejecutar(): never {
    return this.service.ejecutar();
  }
}
