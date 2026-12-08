import { Injectable, NotImplementedException } from '@nestjs/common';

@Injectable()
export class AuthService {
  ejecutar(): never {
    // TODO(etapa-1): devolver la membresía del JWT ya validado. No leer user_metadata.
    throw new NotImplementedException('Auth');
  }
}
