import { Injectable, NotImplementedException } from '@nestjs/common';

@Injectable()
export class NotificacionesService {
  programar(): never {
    // TODO(etapa-2): insertar filas en notificaciones y reintentar los envíos fallidos.
    // Los horarios (día anterior, 24 h, 2 h) no están cerrados. Ver docs/modulos/turnos.md.
    throw new NotImplementedException('notificaciones.programar');
  }
}
