import { Controller, Get } from '@nestjs/common';
import { FalsoRepository } from '../repositories/falso.repository';

/**
 * Fixture del test de arquitectura: un controller que viola RN-0.2
 * importando un repository directamente. Sirve para verificar que tanto
 * las reglas de ESLint como el analizador de capas detectan la violación.
 */
@Controller('falso')
export class FalsoController {
  constructor(private readonly repository: FalsoRepository) {}

  @Get()
  async listar(): Promise<null> {
    return this.repository.buscar();
  }
}
