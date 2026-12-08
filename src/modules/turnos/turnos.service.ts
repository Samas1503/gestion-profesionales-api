import { Injectable, NotImplementedException } from '@nestjs/common';

@Injectable()
export class TurnosService {
  ejecutar(): never {
    // TODO(etapa-2): reservar un turno por DNI sin superponer ocupaciones.
    throw new NotImplementedException('Turnos');
  }
}
