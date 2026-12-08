import { Controller, Get } from '@nestjs/common';
import { DocumentosService } from './documentos.service';

@Controller({ path: 'documentos', version: '1' })
export class DocumentosController {
  constructor(private readonly service: DocumentosService) {}

  @Get()
  ejecutar(): never {
    return this.service.ejecutar();
  }
}
