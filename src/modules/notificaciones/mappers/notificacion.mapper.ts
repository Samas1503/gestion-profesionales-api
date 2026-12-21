import { NotificacionEntidad } from '../entities/notificacion.entity';
import { NotificacionDto } from '../dto/notificacion.dto';

/** Filtrado final: solo los campos del DTO `Notificacion` (spec §7). */
export function mapearNotificacion(n: NotificacionEntidad): NotificacionDto {
  return {
    id: n.id,
    turnoId: n.turnoId,
    canal: n.canal,
    plantilla: n.plantilla,
    programadaPara: n.programadaPara,
    estado: n.estado,
    intentos: n.intentos,
    enviadaEn: n.enviadaEn,
    ultimoErrorCodigo: n.ultimoErrorCodigo,
  };
}
