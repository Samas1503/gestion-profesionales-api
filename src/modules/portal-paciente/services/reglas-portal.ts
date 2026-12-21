import { ErrorDeDominio } from '../../../common/errors/error-de-dominio';
import { Trx } from '../../../database/db-driver';
import { ErrorDeBaseDeDatos } from '../../../database/errores-base-de-datos';
import { VENTANA_DIAS } from '../constantes';
import { DocumentoNormalizado } from '../entities/portal-paciente.entity';
import { ErrorDePortal } from '../errors/errores-portal';
import { PortalPacienteRepository } from '../repositories/portal-paciente.repository';

const DNI_NUMERO = /^\d{7,8}$/;
const TIPO_DOCUMENTO = /^[A-Z0-9][A-Z0-9_ -]{0,19}$/;

/**
 * RN-2.5: el documento viaja normalizado a la base.
 * - tipo: mayúsculas, sin espacios de relleno; default DNI.
 * - número: para DNI quedan solo los dígitos (puntos/espacios/guiones fuera);
 *   para otros tipos se conserva el texto recortado.
 * Forma inválida → 400 en cualquier endpoint (no revela existencia).
 */
export function normalizarDocumento(
  tipo: string | undefined,
  numero: string,
): DocumentoNormalizado {
  const numeroLimpio = numero.trim();
  const tipoLimpio = (tipo ?? 'DNI').trim().toUpperCase();
  if (tipoLimpio === 'DNI') {
    const digitos = numeroLimpio.replace(/\D+/g, '');
    if (!DNI_NUMERO.test(digitos)) throw new ErrorDeDominio('SOLICITUD_INVALIDA');
    return { tipo: 'DNI', numero: digitos };
  }
  if (!TIPO_DOCUMENTO.test(tipoLimpio) || numeroLimpio.length === 0) {
    throw new ErrorDeDominio('SOLICITUD_INVALIDA');
  }
  return { tipo: tipoLimpio, numero: numeroLimpio };
}

/** Parseo estricto de fecha del cliente: inválida → 400. */
export function fechaRequerida(valor: string): Date {
  const fecha = new Date(valor);
  if (Number.isNaN(fecha.getTime())) throw new ErrorDeDominio('SOLICITUD_INVALIDA');
  return fecha;
}

/**
 * Reglas de intervalo del paciente (RN-2.2, RN-2.7):
 * - el intervalo tiene que ser exactamente un hueco libre de `disponibilidad`
 *   dentro de la ventana (desde ahora hasta ahora + 15 días).
 * - si no es hueco libre pero solapa una ocupación existente → TURNO_SUPERPUESTO (409);
 *   si no, es ventana/horario/duración inválida → FUERA_DE_HORARIO (422).
 */
export async function validarHuecoDisponible(
  trx: Trx,
  repo: PortalPacienteRepository,
  profesionalId: string,
  inicio: Date,
  fin: Date,
): Promise<void> {
  if (fin.getTime() <= inicio.getTime()) throw new ErrorDeDominio('SOLICITUD_INVALIDA');
  const ahora = new Date();
  const hasta = new Date(ahora.getTime() + VENTANA_DIAS * 24 * 60 * 60 * 1000);
  const huecos = await repo.disponibilidad(trx, profesionalId, ahora, hasta);
  const esHuecoLibre = huecos.some(
    (h) =>
      new Date(h.inicio).getTime() === inicio.getTime() &&
      new Date(h.fin).getTime() === fin.getTime(),
  );
  if (esHuecoLibre) return;
  if (await repo.existeOcupacionSolapada(trx, profesionalId, inicio, fin)) {
    throw new ErrorDePortal('TURNO_SUPERPUESTO');
  }
  throw new ErrorDePortal('FUERA_DE_HORARIO');
}

/**
 * Llama a reprogramar_turno traduciendo la exclusión gist de ocupaciones
 * (23P01, carrera con otra reserva) al código de dominio TURNO_SUPERPUESTO en
 * vez del CONFLICTO genérico del mapeo global.
 */
export async function reprogramarConSolape(
  trx: Trx,
  repo: PortalPacienteRepository,
  e: {
    turnoId: string;
    inicio: Date;
    fin: Date;
    recordatorio24hEn: Date | null;
    recordatorio2hEn: Date | null;
  },
): Promise<boolean> {
  try {
    return await repo.reprogramarTurno(trx, e);
  } catch (error) {
    if (error instanceof ErrorDeBaseDeDatos && error.codigo === '23P01') {
      throw new ErrorDePortal('TURNO_SUPERPUESTO');
    }
    throw error;
  }
}

/** Recordatorios solo si caen en el futuro (RN-2.23: no encolar en el pasado). */
export function recordatoriosPara(
  inicio: Date,
  ahora: Date = new Date(),
): { recordatorio24hEn: Date | null; recordatorio2hEn: Date | null } {
  const r24 = new Date(inicio.getTime() - 24 * 60 * 60 * 1000);
  const r2 = new Date(inicio.getTime() - 2 * 60 * 60 * 1000);
  return {
    recordatorio24hEn: r24.getTime() > ahora.getTime() ? r24 : null,
    recordatorio2hEn: r2.getTime() > ahora.getTime() ? r2 : null,
  };
}
