import { Injectable, Logger, MessageEvent } from '@nestjs/common';
import { Observable } from 'rxjs';
import { ErrorDeDominio } from '../../../common/errors/error-de-dominio';
import { TransactionRunner } from '../../../database/transaction-runner';
import { INTERVALO_LATIDO_MS, INTERVALO_SONDA_MS, VENTANA_DIAS } from '../constantes';
import { PortalPacienteRepository } from '../repositories/portal-paciente.repository';

/** Evento de cambio de ocupación: SOLO {profesionalId, fecha} (RN-2.30, mínimo necesario). */
type EventoCambio = { profesionalId: string; fecha: string };

/**
 * HU-2.20: stream SSE de cambios de disponibilidad de un profesional.
 *
 * Sin LISTEN/NOTIFY (el driver PGlite de tests no lo soporta): cada conexión
 * sondea `disponibilidad` cada ~5 s y emite un evento por cada fecha cuyo
 * conjunto de huecos cambió respecto del sondeo anterior. Heartbeat cada ~30 s
 * como comentario SSE para mantener viva la conexión. El teardown limpia los
 * dos timers al desconectarse el cliente (jest los detectaría como handles).
 */
@Injectable()
export class DisponibilidadEventosService {
  private readonly logger = new Logger(DisponibilidadEventosService.name);

  constructor(
    private readonly runner: TransactionRunner,
    private readonly repo: PortalPacienteRepository,
  ) {}

  async stream(e: {
    tenantSlug: string;
    profesionalId: string;
  }): Promise<Observable<MessageEvent>> {
    const tenantId = await this.runner.runSinTenant((trx) =>
      this.repo.tenantIdPorSlug(trx, e.tenantSlug),
    );
    if (!tenantId) throw new ErrorDeDominio('NO_ENCONTRADO');

    // Una sola transacción secuencial: el driver de PGlite comparte la conexión
    // y dos transacciones concurrentes se pisan el search_path/set_config.
    const { zonaHoraria, profesionalExiste } = await this.runner.runEnTenantId(
      tenantId,
      async (trx) => {
        const lista = await this.repo.profesionalesConAgenda(trx);
        const zona = await this.repo.zonaHorariaTenant(trx, tenantId);
        return {
          zonaHoraria: zona,
          profesionalExiste: lista.some((p) => p.id === e.profesionalId),
        };
      },
    );
    if (!profesionalExiste) throw new ErrorDeDominio('NO_ENCONTRADO');
    const zona = zonaHoraria ?? 'UTC';

    return new Observable<MessageEvent>((suscriptor) => {
      /** Huecos por fecha local del tenant (YYYY-MM-DD). */
      const snapshot = async (): Promise<Map<string, Set<string>>> => {
        const ahora = new Date();
        const hasta = new Date(ahora.getTime() + VENTANA_DIAS * 24 * 60 * 60 * 1000);
        const huecos = await this.runner.runEnTenantId(tenantId, (trx) =>
          this.repo.disponibilidad(trx, e.profesionalId, ahora, hasta),
        );
        const porFecha = new Map<string, Set<string>>();
        for (const h of huecos) {
          const fecha = new Date(h.inicio).toLocaleDateString('en-CA', { timeZone: zona });
          const conjunto = porFecha.get(fecha) ?? new Set<string>();
          conjunto.add(h.inicio);
          porFecha.set(fecha, conjunto);
        }
        return porFecha;
      };

      const emitir = (cambio: EventoCambio) => {
        suscriptor.next({ type: 'ocupacion', data: cambio });
      };

      let anterior: Map<string, Set<string>> | null = null;
      let sondeando = false;
      const sondear = async () => {
        if (sondeando) return; // un sondeo lento no se apila con el siguiente tick
        sondeando = true;
        try {
          const actual = await snapshot();
          if (anterior !== null) {
            const fechas = new Set([...anterior.keys(), ...actual.keys()]);
            for (const fecha of fechas) {
              const antes = anterior.get(fecha) ?? new Set<string>();
              const ahora = actual.get(fecha) ?? new Set<string>();
              if (antes.size !== ahora.size || [...antes].some((x) => !ahora.has(x))) {
                emitir({ profesionalId: e.profesionalId, fecha });
              }
            }
          }
          anterior = actual;
        } catch (error) {
          // Fallo transitorio del sondeo: el stream sigue vivo; el próximo tick reintenta.
          this.logger.warn(`Sondeo SSE de disponibilidad falló: ${(error as Error).message}`);
        } finally {
          sondeando = false;
        }
      };

      void sondear(); // baseline inmediato: no emite (no hay "antes" para comparar)
      const sonda = setInterval(() => void sondear(), INTERVALO_SONDA_MS);
      const latido = setInterval(() => {
        suscriptor.next({ comment: 'hb' });
      }, INTERVALO_LATIDO_MS);

      return () => {
        clearInterval(sonda);
        clearInterval(latido);
      };
    });
  }
}
