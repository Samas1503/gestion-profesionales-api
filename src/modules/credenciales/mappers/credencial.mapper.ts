import { CredencialDetalleDto } from '../dto/credencial-detalle.dto';
import { CredencialConLegajo } from '../entities/credencial.entity';

/**
 * Arma el DTO de impresión. El token nunca sale como campo suelto (RN-1.9):
 * solo como último segmento de `urlVerificacion`.
 */
export function mapearCredencialDetalle(
  credencial: CredencialConLegajo,
  urlVerificacionBase: string,
): CredencialDetalleDto {
  const base = urlVerificacionBase.replace(/\/+$/, '');
  return {
    id: credencial.id,
    nombreCompleto: credencial.nombreCompleto,
    matricula: credencial.matricula,
    emitidaEn: credencial.emitidaEn.toISOString(),
    urlVerificacion: `${base}/${credencial.tokenVerificacion}`,
    fotoUrl: credencial.fotoUrl,
  };
}
