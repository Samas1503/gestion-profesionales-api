import { Injectable } from '@nestjs/common';
import { createHash, randomInt } from 'node:crypto';
import { ErrorDeDominio } from '../../../common/errors/error-de-dominio';
import { TransactionRunner } from '../../../database/transaction-runner';
import { Trx } from '../../../database/db-driver';
import { AuditoriaService } from '../../auditoria/auditoria.service';
import { OTP_DURACION_MS, OTP_MAX_INTENTOS } from '../constantes';
import { SesionPortal, TurnoPacienteEntidad } from '../entities/portal-paciente.entity';
import { ErrorDePortal } from '../errors/errores-portal';
import { PortalPacienteRepository } from '../repositories/portal-paciente.repository';
import {
  fechaRequerida,
  normalizarDocumento,
  recordatoriosPara,
  reprogramarConSolape,
  validarHuecoDisponible,
} from './reglas-portal';
import { TokenPortalService } from './token-portal.service';

function hashOtp(codigo: string): string {
  // SHA-256 plano (RN-2.28): códigos de 10^6 no admiten KDF lento como
  // protección única; la defensa real es intentos + vencimiento + un solo uso.
  return createHash('sha256').update(codigo).digest('hex');
}

/**
 * Casos de uso del portal del paciente (HU-2.15 a HU-2.17).
 * Anti-enumeración: solicitarOtp siempre responde igual y los errores de
 * pertenencia/tenant son NO_ENCONTRADO uniforme; los de credenciales,
 * NO_AUTENTICADO uniforme.
 */
@Injectable()
export class PortalPacienteService {
  constructor(
    private readonly runner: TransactionRunner,
    private readonly repo: PortalPacienteRepository,
    private readonly tokens: TokenPortalService,
    private readonly auditoria: AuditoriaService,
  ) {}

  private async tenantIdResuelto(tenantSlug: string): Promise<string> {
    const tenantId = await this.runner.runSinTenant((trx) =>
      this.repo.tenantIdPorSlug(trx, tenantSlug),
    );
    if (!tenantId) throw new ErrorDeDominio('NO_ENCONTRADO');
    return tenantId;
  }

  /**
   * HU-2.15 paso 1: genera un código de 6 dígitos, guarda su hash con
   * vencimiento de 10 minutos y encola el envío por WhatsApp si el documento
   * tiene un teléfono en turnos previos. La respuesta es siempre 202 e idéntica
   * para documentos inexistentes o sin teléfono.
   */
  async solicitarOtp(e: {
    tenantSlug: string;
    documentoTipo?: string;
    documentoNumero: string;
  }): Promise<void> {
    const documento = normalizarDocumento(e.documentoTipo, e.documentoNumero);
    const tenantId = await this.tenantIdResuelto(e.tenantSlug);
    const codigo = randomInt(0, 1_000_000).toString().padStart(6, '0');
    const expiraEn = new Date(Date.now() + OTP_DURACION_MS);
    await this.runner.runEnTenantId(tenantId, async (trx) => {
      const telefono = await this.repo.crearOtp(trx, {
        documentoTipo: documento.tipo,
        documentoNumero: documento.numero,
        codigoHash: hashOtp(codigo),
        expiraEn,
      });
      // Sin teléfono no hay envío; el código queda guardado igual para que la
      // respuesta y los tiempos no distingan documentos existentes.
      if (telefono) {
        await this.repo.encolarNotificacion(trx, {
          canal: 'whatsapp',
          plantilla: 'otp',
          destino: telefono,
          payload: { codigo },
        });
      }
    });
  }

  /**
   * HU-2.15 paso 2: valida el OTP (hash + intentos + vencimiento + un solo uso,
   * atómico en base) y emite el token de portal de 30 minutos. Cualquier fallo
   * es el mismo 401: no se distingue documento inexistente de código incorrecto.
   */
  async crearSesion(e: {
    tenantSlug: string;
    documentoTipo?: string;
    documentoNumero: string;
    codigo: string;
  }): Promise<{ tokenPortal: string; expiraEn: string }> {
    const documento = normalizarDocumento(e.documentoTipo, e.documentoNumero);
    const tenantId = await this.tenantIdResuelto(e.tenantSlug);
    const valido = await this.runner.runEnTenantId(tenantId, (trx) =>
      this.repo.validarOtp(trx, {
        documentoTipo: documento.tipo,
        documentoNumero: documento.numero,
        codigoHash: hashOtp(e.codigo),
        maxIntentos: OTP_MAX_INTENTOS,
      }),
    );
    if (!valido) throw new ErrorDeDominio('NO_AUTENTICADO');
    const emitido = this.tokens.firmar({
      tenantId,
      documentoTipo: documento.tipo,
      documentoNumero: documento.numero,
    });
    return { tokenPortal: emitido.token, expiraEn: emitido.expiraEn };
  }

  /** HU-2.16: turnos futuros no cancelados del documento autenticado. */
  async turnosMios(sesion: SesionPortal): Promise<TurnoPacienteEntidad[]> {
    return this.runner.runEnTenantId(sesion.tenantId, (trx) =>
      this.repo.turnosDeDocumento(trx, sesion.documentoTipo, sesion.documentoNumero),
    );
  }

  /**
   * Turno del propio documento. La pertenencia es 404 uniforme: un turno de
   * otro documento es indistinguible de uno inexistente. Un turno propio ya
   * cancelado existe pero no admite la acción → 422.
   */
  private async turnoPropio(
    trx: Trx,
    sesion: SesionPortal,
    turnoId: string,
  ): Promise<TurnoPacienteEntidad> {
    const lista = await this.repo.turnosDeDocumento(
      trx,
      sesion.documentoTipo,
      sesion.documentoNumero,
    );
    const turno = lista.find((t) => t.id === turnoId);
    if (turno) return turno;
    // turnos_de_documento excluye cancelados/pasados: distinguir "propio pero
    // no accionable" de "ajeno o inexistente" cuesta una consulta extra.
    const puntual = await this.repo.turnoDeDocumentoPorId(
      trx,
      turnoId,
      sesion.documentoTipo,
      sesion.documentoNumero,
    );
    if (!puntual) throw new ErrorDeDominio('NO_ENCONTRADO');
    throw new ErrorDePortal(
      'TRANSICION_INVALIDA',
      'El turno existe pero su estado no admite la operación',
    );
  }

  /** HU-2.17: cancela un turno propio; idempotente solo en el sentido de que reintentar da 422. */
  async cancelarMio(sesion: SesionPortal, turnoId: string): Promise<TurnoPacienteEntidad> {
    return this.runner.runEnTenantId(sesion.tenantId, async (trx) => {
      const turno = await this.turnoPropio(trx, sesion, turnoId);
      const ok = await this.repo.cancelarTurno(trx, turnoId);
      if (!ok) {
        throw new ErrorDePortal('TRANSICION_INVALIDA', 'El turno ya no admite cancelación');
      }
      await this.auditoria.registrar(trx, {
        accion: 'turno.cancelar',
        recursoTipo: 'turno',
        recursoId: turnoId,
        detalle: { via: 'portal_paciente' },
      });
      return { ...turno, estado: 'cancelado' };
    });
  }

  /**
   * HU-2.17: reprograma a un hueco exacto de la disponibilidad vigente
   * (RN-2.2: desde hoy hasta +15 días). El cambio, la ocupación y la fila de
   * auditoría viajan en la misma transacción; la exclusión gist ante carrera
   * llega como error de base → CONFLICTO por el mapeo compartido.
   */
  async reprogramarMio(
    sesion: SesionPortal,
    turnoId: string,
    e: { inicio: string; fin: string },
  ): Promise<TurnoPacienteEntidad> {
    const inicio = fechaRequerida(e.inicio);
    const fin = fechaRequerida(e.fin);
    return this.runner.runEnTenantId(sesion.tenantId, async (trx) => {
      const turno = await this.turnoPropio(trx, sesion, turnoId);
      await validarHuecoDisponible(trx, this.repo, turno.profesionalId, inicio, fin);
      const recordatorios = recordatoriosPara(inicio);
      const ok = await reprogramarConSolape(trx, this.repo, {
        turnoId,
        inicio,
        fin,
        recordatorio24hEn: recordatorios.recordatorio24hEn,
        recordatorio2hEn: recordatorios.recordatorio2hEn,
      });
      if (!ok) {
        throw new ErrorDePortal('TRANSICION_INVALIDA', 'El turno ya no admite reprogramación');
      }
      await this.auditoria.registrar(trx, {
        accion: 'turno.reprogramar',
        recursoTipo: 'turno',
        recursoId: turnoId,
        detalle: { via: 'portal_paciente' },
      });
      return { ...turno, inicio: inicio.toISOString(), fin: fin.toISOString(), estado: 'nuevo' };
    });
  }
}
