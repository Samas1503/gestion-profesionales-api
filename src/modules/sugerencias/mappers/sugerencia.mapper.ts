import { SugerenciaDto } from '../dto/sugerencia.dto';
import { SugerenciaEntity } from '../entities/sugerencia.entity';

export function mapearSugerencia(
  e: SugerenciaEntity,
  opciones: { mostrarAutor: boolean; incluirTexto: boolean },
): SugerenciaDto {
  const dto: SugerenciaDto = {
    id: e.id,
    tipo: e.tipo,
    estado: e.estado,
    extracto: e.texto.slice(0, 200),
    respuesta: e.respuesta,
    respondidaEn: e.respondidaEn,
    cerradaEn: e.cerradaEn,
    creadoEn: e.creadoEn,
  };
  if (opciones.incluirTexto) dto.texto = e.texto;
  if (opciones.mostrarAutor) dto.autor = { ...e.autor };
  return dto;
}
