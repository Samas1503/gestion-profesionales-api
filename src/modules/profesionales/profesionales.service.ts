import { Injectable, NotImplementedException } from '@nestjs/common';

@Injectable()
export class ProfesionalesService {
  ejecutar(): never {
    // TODO(etapa-1): listar legajos del tenant activo.
    throw new NotImplementedException('Profesionales');
  }
}
