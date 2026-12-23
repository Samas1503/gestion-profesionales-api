import { CredencialDetalleDto } from '../dto/credencial-detalle.dto';
import { CredencialResumenListadoDto } from '../dto/credencial-listado.dto';
import { CredencialConLegajo, CredencialListadoEntity } from '../entities/credencial.entity';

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

/**
 * Ítem de la galería. La base ya viene validada por el service cuando la
 * página tiene al menos una credencial vigente; sin credencial no se la usa.
 * Nunca copia el token a una clave propia ni campos ajenos al DTO.
 */
export function mapearCredencialResumenListado(
  fila: CredencialListadoEntity,
  urlVerificacionBase: string | null,
): CredencialResumenListadoDto {
  const base = urlVerificacionBase?.replace(/\/+$/, '') ?? null;
  return {
    profesionalId: fila.profesionalId,
    nombreCompleto: fila.nombreCompleto,
    matricula: fila.matricula,
    fotoUrl: fila.fotoUrl,
    emitidaEn: fila.emitidaEn?.toISOString() ?? null,
    urlVerificacion: fila.tokenVerificacion && base ? `${base}/${fila.tokenVerificacion}` : null,
    estadoHabilitacion: fila.estadoHabilitacion,
  };
}
