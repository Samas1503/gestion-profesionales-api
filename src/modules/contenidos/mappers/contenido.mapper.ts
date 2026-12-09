import { ContenidoDto, ContenidoPublicoDto } from '../dto/contenido.dto';
import { ContenidoEntidad, ContenidoPublicoEntidad } from '../entities/contenido.entity';

export function mapearContenido(c: ContenidoEntidad): ContenidoDto {
  return {
    id: c.id,
    tipo: c.tipo,
    titulo: c.titulo,
    cuerpo: c.cuerpo,
    inicio: c.inicio,
    fin: c.fin,
    abiertoOtrasProvincias: c.abiertoOtrasProvincias,
    publicado: c.publicado,
    creadoEn: c.creadoEn,
    actualizadoEn: c.actualizadoEn,
  };
}

export function mapearContenidoPublico(c: ContenidoPublicoEntidad): ContenidoPublicoDto {
  return {
    id: c.id,
    tipo: c.tipo,
    titulo: c.titulo,
    cuerpo: c.cuerpo,
    inicio: c.inicio,
    fin: c.fin,
    abiertoOtrasProvincias: c.abiertoOtrasProvincias,
  };
}
