import { Injectable, NotImplementedException } from '@nestjs/common';

@Injectable()
export class HistoriaClinicaService {
  ejecutar(): never {
    // TODO(etapa-4): crear y consultar la historia clínica del profesional autenticado.
    throw new NotImplementedException('HistoriaClinica');
  }
}
