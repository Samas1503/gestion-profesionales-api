import { Injectable, NotFoundException } from '@nestjs/common';

/**
 * Fixture del test de arquitectura: un service que viola RN-0.3
 * importando una subclase de HttpException en vez de lanzar ErrorDeDominio.
 */
@Injectable()
export class FalsoService {
  async obtener(): Promise<never> {
    throw new NotFoundException('no existe');
  }
}
