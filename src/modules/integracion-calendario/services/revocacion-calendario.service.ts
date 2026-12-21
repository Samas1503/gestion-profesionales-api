import { Inject, Injectable, Logger } from '@nestjs/common';
import { TransactionRunner } from '../../../database/transaction-runner';
import { AadSecreto, CifradoTokensService, ErrorCifradoTokens } from './cifrado-tokens.service';
import {
  ErrorGoogle,
  GOOGLE_CALENDAR_CLIENT,
  GoogleCalendarClient,
} from '../providers/google-calendar.client';
import { CalendarioRepository } from '../repositories/calendario.repository';
import { SecretoParaRevocar } from '../entities/calendario.entity';

/** Reintentos de revocación: backoff exponencial 1 min → tope 15 min. */
export const REVOCACION_ESPERA_BASE_MS = 60_000;
export const REVOCACION_ESPERA_MAX_MS = 15 * 60_000;
/** §4.4.4: el material retenido para revocar no vive más de 24 horas. */
export const REVOCACION_LIMITE_MS = 24 * 60 * 60_000;

export function esperaRevocacionMs(intentos: number): number {
  return Math.min(
    REVOCACION_ESPERA_BASE_MS * 2 ** Math.max(intentos - 1, 0),
    REVOCACION_ESPERA_MAX_MS,
  );
}

export function aadRefreshToken(e: {
  tenantId: string;
  userId: string;
  conexionId: string;
}): AadSecreto {
  return {
    tenantId: e.tenantId,
    userId: e.userId,
    proveedor: 'google',
    tipo: 'refresh_token',
    sujetoTipo: 'conexion',
    sujetoId: e.conexionId,
  };
}

/**
 * Revocación best effort del refresh token (anexo §4.4, §4.5, §9.3.11).
 *
 * La comparten la desconexión voluntaria (primer intento sincrónico), la
 * reconexión y la baja (primer intento del barrido) y los reintentos del
 * worker. Solo opera sobre material de conexiones que ya no están
 * `conectada`: ese ciphertext nunca vuelve a servir para sincronizar.
 *
 * Resultados:
 * - éxito o `invalid_token` → borrado físico del material;
 * - red/timeout/5xx u otro error → `revocacion_pendiente` con reintento por
 *   worker y límite de 24 h desde la primera marca;
 * - ciphertext ilegible (AEAD/KEK) → no se relaja la verificación ni se
 *   reintenta descifrar: queda pendiente hasta el límite y el barrido lo
 *   elimina con alerta (§9.3.12, §13).
 */
@Injectable()
export class RevocacionCalendarioService {
  private readonly logger = new Logger(RevocacionCalendarioService.name);

  constructor(
    private readonly runner: TransactionRunner,
    private readonly repo: CalendarioRepository,
    private readonly cifrado: CifradoTokensService,
    @Inject(GOOGLE_CALENDAR_CLIENT) private readonly google: GoogleCalendarClient,
  ) {}

  /** Un intento de revocación sobre la conexión indicada (fuera de toda tx). */
  async revocarMaterial(tenantId: string, conexionId: string): Promise<void> {
    const secreto = await this.runner.runSistema(tenantId, (trx) =>
      this.repo.secretoDeConexion(trx, conexionId),
    );
    if (!secreto) return;
    await this.intentarRevocacion(tenantId, {
      ...secreto,
      proximaRevocacionEn: null,
    });
  }

  /** Barrido del worker: procesa reintentos vencidos y primeros intentos. */
  async procesarPendientes(tenantId: string, limite = 20): Promise<void> {
    const pendientes = await this.runner.runSistema(tenantId, (trx) =>
      this.repo.secretosParaRevocar(trx, limite),
    );
    for (const secreto of pendientes) {
      try {
        await this.intentarRevocacion(tenantId, secreto);
      } catch (error) {
        // El barrido sigue con la siguiente conexión; la fila quedó marcada.
        this.logger.error(`Revocación de calendario falló: ${(error as Error).message}`);
      }
    }
  }

  private async intentarRevocacion(tenantId: string, secreto: SecretoParaRevocar): Promise<void> {
    const ahora = new Date();

    // Plazo agotado sin confirmación (§4.4.4): se elimina el material y queda
    // la alerta operativa — el usuario puede revocar manualmente desde Google.
    if (secreto.revocacionLimiteEn && new Date(secreto.revocacionLimiteEn) <= ahora) {
      await this.runner.runSistema(tenantId, (trx) =>
        this.repo.eliminarSecretos(trx, secreto.conexionId),
      );
      this.logger.warn('Revocación de token de calendario agotada sin confirmación de Google');
      return;
    }

    let refreshToken: string;
    try {
      refreshToken = this.cifrado.descifrar({
        ciphertext: secreto.refreshTokenCifrado,
        claveDatosEnvuelta: secreto.claveDatosEnvuelta,
        versionClave: secreto.versionClave,
        aad: aadRefreshToken({
          tenantId,
          userId: secreto.userId,
          conexionId: secreto.conexionId,
        }),
      });
    } catch (error) {
      if (error instanceof ErrorCifradoTokens) {
        // Fallo determinista: reintentar no descifra. Se retiene hasta el
        // límite para el ciclo pendiente→agotada→eliminada con alerta.
        this.logger.warn(`Material de calendario ilegible (${error.codigo}); revocación imposible`);
        await this.marcarPendiente(tenantId, secreto, ahora);
        return;
      }
      throw error;
    }

    try {
      await this.google.revocarToken(refreshToken);
    } catch (error) {
      // Todo fallo de la llamada queda pendiente con backoff y límite de 24 h.
      if (error instanceof ErrorGoogle) {
        await this.marcarPendiente(tenantId, secreto, ahora, error.opciones.retryAfterMs);
        return;
      }
      throw error;
    } finally {
      refreshToken = '';
    }

    await this.runner.runSistema(tenantId, (trx) =>
      this.repo.eliminarSecretos(trx, secreto.conexionId),
    );
  }

  private async marcarPendiente(
    tenantId: string,
    secreto: SecretoParaRevocar,
    ahora: Date,
    retryAfterMs?: number,
  ): Promise<void> {
    const proximoIntento = secreto.revocacionIntentos + 1;
    const espera = retryAfterMs ?? esperaRevocacionMs(proximoIntento);
    await this.runner.runSistema(tenantId, (trx) =>
      this.repo.marcarRevocacionPendiente(trx, {
        conexionId: secreto.conexionId,
        proximaEn: new Date(ahora.getTime() + espera),
        limiteEn: new Date(ahora.getTime() + REVOCACION_LIMITE_MS),
      }),
    );
  }
}
