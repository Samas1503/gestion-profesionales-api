import { Injectable, NotImplementedException } from '@nestjs/common';

@Injectable()
export class ContenidosService {
  ejecutar(): never {
    // TODO(etapa-3): publicar cursos, eventos, autoridades y legislación del tenant.
    throw new NotImplementedException('Contenidos');
  }
}
