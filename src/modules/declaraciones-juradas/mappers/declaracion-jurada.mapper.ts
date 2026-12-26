import {
  DeclaracionJuradaDto,
  DeclaracionJuradaTextoDto,
} from '../dto/declaracion-jurada.dto';
import {
  DeclaracionJuradaEntidad,
  DeclaracionJuradaTextoEntidad,
} from '../entities/declaracion-jurada.entity';

/**
 * Lista blanca explícita: el detalle y la evidencia solo salen por estas
 * rutas internas autorizadas; jamás en endpoints públicos (RN-3.29).
 */
export function mapearTexto(t: DeclaracionJuradaTextoEntidad): DeclaracionJuradaTextoDto {
  return {
    id: t.id,
    version: t.version,
    texto: t.texto,
    vigente: t.vigente,
    creadoEn: t.creadoEn,
  };
}

export function mapearDeclaracion(d: DeclaracionJuradaEntidad): DeclaracionJuradaDto {
  return {
    id: d.id,
    profesionalId: d.profesionalId,
    textoVersion: d.textoVersion,
    textoSnapshot: d.textoSnapshot,
    modalidad: d.modalidad,
    detalle: d.detalle,
    metodo: d.metodo,
    evidencia: { ip: d.evidencia.ip, userAgent: d.evidencia.userAgent },
    aceptadaEn: d.aceptadaEn,
    estado: d.estado,
  };
}
