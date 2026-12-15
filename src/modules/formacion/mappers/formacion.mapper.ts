import { FormacionDto } from '../dto/formacion.dto';
import { FormacionEntity } from '../entities/formacion.entity';

export function mapearFormacion(e: FormacionEntity): FormacionDto {
  return {
    id: e.id,
    tipo: e.tipo,
    titulo: e.titulo,
    institucion: e.institucion,
    fecha: e.fecha,
    anio: e.anio,
    horas: e.horas,
    detalle: e.detalle,
    documentoId: e.documentoId,
    tieneRespaldo: e.tieneRespaldo,
    estadoValidacion: e.estadoValidacion,
    validadaEn: e.validadaEn,
  };
}
