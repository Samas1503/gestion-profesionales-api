import { Injectable, NotImplementedException } from '@nestjs/common';

@Injectable()
export class DocumentosService {
  ejecutar(): never {
    // TODO(etapa-1): registrar documentación presentada y faltante del legajo.
    throw new NotImplementedException('Documentos');
  }
}
