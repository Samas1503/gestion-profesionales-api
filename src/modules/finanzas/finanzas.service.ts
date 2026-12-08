import { Injectable, NotImplementedException } from '@nestjs/common';

@Injectable()
export class FinanzasService {
  ejecutar(): never {
    // TODO(etapa-5): registrar ingresos y gastos del tenant. Sin montos de ejemplo.
    throw new NotImplementedException('Finanzas');
  }
}
