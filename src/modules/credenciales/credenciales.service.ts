import { Injectable, NotImplementedException } from '@nestjs/common';

@Injectable()
export class CredencialesService {
  emitir(): never {
    // TODO(etapa-1): emitir un token opaco para el QR. No usar la matrícula como token.
    throw new NotImplementedException('credenciales.emitir');
  }

  verificar(_token: string): never {
    // TODO(etapa-1): llamar a app.verificar_credencial. Devolver solo nombre, matrícula y habilitación.
    throw new NotImplementedException('credenciales.verificar');
  }
}
