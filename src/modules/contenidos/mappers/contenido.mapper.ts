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
    portada: c.portadaArchivoId
      ? {
          archivoId: c.portadaArchivoId,
          urlContenido: `/v1/archivos/${c.portadaArchivoId}/contenido`,
        }
      : null,
    publicado: c.publicado,
    creadoEn: c.creadoEn,
    actualizadoEn: c.actualizadoEn,
  };
}

export function mapearContenidoPublico(
  c: ContenidoPublicoEntidad,
  tenantSlug: string,
): ContenidoPublicoDto {
  return {
    id: c.id,
    tipo: c.tipo,
    titulo: c.titulo,
    cuerpo: c.cuerpo,
    inicio: c.inicio,
    fin: c.fin,
    abiertoOtrasProvincias: c.abiertoOtrasProvincias,
    portadaUrl:
      c.tienePortada && (c.tipo === 'curso' || c.tipo === 'evento')
        ? `/v1/publico/${tenantSlug}/contenidos/${c.id}/portada`
        : null,
    ...(c.disertantes !== undefined
      ? {
          disertantes: c.disertantes.map((d) => ({
            nombreCompleto: d.nombreCompleto,
            tituloProfesional: d.tituloProfesional,
            presentacion: d.presentacion,
            orden: d.orden,
          })),
        }
      : {}),
    ...(c.convocatoria !== undefined
      ? {
          convocatoria: c.convocatoria
            ? {
                apertura: c.convocatoria.apertura,
                cierre: c.convocatoria.cierre,
                cupo: c.convocatoria.cupo,
                destinatarios: c.convocatoria.destinatarios,
                costo: c.convocatoria.costo,
              }
            : null,
        }
      : {}),
  };
}
