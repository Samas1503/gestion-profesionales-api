import { SolicitudMatriculacionDto } from '../dto/solicitud-matriculacion.dto';
import { SolicitudMatriculacionEntity } from '../entities/solicitud-matriculacion.entity';

export function mapearSolicitudMatriculacion(
  e: SolicitudMatriculacionEntity,
): SolicitudMatriculacionDto {
  return {
    id: e.id,
    nombreCompleto: e.nombreCompleto,
    email: e.email,
    telefono: e.telefono,
    estado: e.estado,
    documentos: e.documentos.map((d) => ({ tipo: d.tipo, detalle: d.detalle })),
    motivoResolucion: e.motivoResolucion,
    profesionalId: e.profesionalId,
    creadoEn: e.creadoEn,
    resueltaEn: e.resueltaEn,
  };
}
