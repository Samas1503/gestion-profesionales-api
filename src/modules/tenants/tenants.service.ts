import { Injectable, NotImplementedException } from '@nestjs/common';

@Injectable()
export class TenantsService {
  ejecutar(): never {
    // TODO(fundacion): alta y lectura de tenants. El alta corre con el rol de migración hasta que exista un administrador de plataforma.
    throw new NotImplementedException('Tenants');
  }
}
