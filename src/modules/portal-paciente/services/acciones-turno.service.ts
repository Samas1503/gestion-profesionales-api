import { Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { ErrorDeDominio } from '../../../common/errors/error-de-dominio';
import { Trx } from '../../../database/db-driver';
import { TransactionRunner } from '../../../database/transaction-runner';
import { AuditoriaService } from '../../auditoria/auditoria.service';
import { AccionTurnoEntidad, AccionTurnoResultado } from '../entities/portal-paciente.entity';
import { ErrorDePortal } from '../errors/errores-portal';
import { PortalPacienteRepository } from '../repositories/portal-paciente.repository';
import {
  fechaRequerida,
  recordatoriosPara,
  reprogramarConSolape,
  validarHuecoDisponible,
} from './reglas-portal';

/**
 * HU-2.18/2.19: enlaces firmados de una acción (token en la ruta del
 * recordatorio/confirmación). El token nunca se guarda en claro: la base lo
 * compara por hash SHA-256.
 *
 * Contexto de ejecución: runSistema. El contexto público no tiene rol y la
 * política RESTRICTIVE de acciones_turno lo bloquea; la autorización de esta
 * vía es el token de 256 bits en la URL, con un solo uso atómico
 * (consumir_accion_turno) y vencimiento.
 *
 * Idempotencia: un token ya consumido responde 200 con el estado actual del
 * turno (la re-apertura del enlace no es un error). Un token inexistente,
 * vencido o con turno eliminado da el mismo 404 uniforme.
 */
@Injectable()
export class AccionesTurnoService {
  constructor(
    private readonly runner: TransactionRunner,
    private readonly repo: PortalPacienteRepository,
    private readonly auditoria: AuditoriaService,
  ) {}

  private respuesta(f: AccionTurnoEntidad): AccionTurnoResultado {
    return {
      accion: f.accion,
      turnoId: f.turnoId,
      profesionalId: f.profesionalId,
      estado: f.turnoEstado,
      inicio: f.turnoInicio,
      fin: f.turnoFin,
    };
  }

  /** Estado vigente del turno tras una mutación o ante una carrera de consumo. */
  private async estadoActual(trx: Trx, f: AccionTurnoEntidad): Promise<AccionTurnoResultado> {
    const actual = await this.repo.turnoPorIdSistema(trx, f.turnoId);
    if (!actual) throw new ErrorDeDominio('NO_ENCONTRADO');
    return {
      accion: f.accion,
      turnoId: f.turnoId,
      profesionalId: actual.profesionalId,
      estado: actual.estado,
      inicio: actual.inicio,
      fin: actual.fin,
    };
  }

  async resolver(e: {
    tenantSlug: string;
    token: string;
    inicio?: string;
    fin?: string;
  }): Promise<AccionTurnoResultado> {
    const tenantId = await this.runner.runSinTenant((trx) =>
      this.repo.tenantIdPorSlug(trx, e.tenantSlug),
    );
    if (!tenantId) throw new ErrorDeDominio('NO_ENCONTRADO');
    const tokenHash = createHash('sha256').update(e.token).digest('hex');

    return this.runner.runSistema(tenantId, async (trx) => {
      const accion = await this.repo.accionPorTokenHash(trx, tokenHash);
      if (!accion) throw new ErrorDeDominio('NO_ENCONTRADO');
      // Re-apertura idempotente: ya consumido → estado actual, sin re-aplicar.
      if (accion.usadoEn) return this.respuesta(accion);
      // Vencido se reporta igual que inexistente: el enlace no revela nada.
      if (new Date(accion.expiraEn).getTime() <= Date.now()) {
        throw new ErrorDeDominio('NO_ENCONTRADO');
      }
      // Turno cancelado: ya no hay acción posible; devolver estado sin consumir.
      if (accion.turnoEstado === 'cancelado') return this.respuesta(accion);

      if (accion.accion === 'confirmar') {
        const consumido = await this.repo.consumirAccionTurno(trx, tokenHash);
        if (!consumido) return this.estadoActual(trx, accion); // carrera: otro lo usó
        // false (p. ej. ya confirmado por otra vía) no es error: el estado
        // resultante se relee y se responde igual.
        await this.repo.confirmarTurno(trx, accion.turnoId);
        await this.auditoria.registrar(trx, {
          accion: 'turno.confirmar',
          recursoTipo: 'turno',
          recursoId: accion.turnoId,
          detalle: { via: 'enlace_firmado' },
        });
        return this.estadoActual(trx, accion);
      }

      // accion === 'reprogramar'
      if (e.inicio === undefined && e.fin === undefined) {
        // Primera llamada sin cuerpo (HU-2.19): estado actual + profesionalId
        // para consultar la disponibilidad pública. No consume el token.
        return this.respuesta(accion);
      }
      if (!e.inicio || !e.fin) throw new ErrorDeDominio('SOLICITUD_INVALIDA');
      const inicio = fechaRequerida(e.inicio);
      const fin = fechaRequerida(e.fin);

      // Validar ANTES de consumir: si el hueco no sirve, el enlace sigue vivo
      // y el paciente puede elegir otro.
      await validarHuecoDisponible(trx, this.repo, accion.profesionalId, inicio, fin);
      const consumido = await this.repo.consumirAccionTurno(trx, tokenHash);
      if (!consumido) return this.estadoActual(trx, accion);
      const recordatorios = recordatoriosPara(inicio);
      const ok = await reprogramarConSolape(trx, this.repo, {
        turnoId: accion.turnoId,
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
        recursoId: accion.turnoId,
        detalle: { via: 'enlace_firmado' },
      });
      return this.estadoActual(trx, accion);
    });
  }
}
