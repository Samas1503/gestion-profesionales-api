import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { ConfiguracionService } from '../../../config/configuracion.service';
import { Configuracion } from '../../../config/configuracion';
import { contextoRequest, Sesion } from '../../../common/contexto/contexto-request';
import { ErrorDeDominio } from '../../../common/errors/error-de-dominio';
import { TransactionRunner } from '../../../database/transaction-runner';
import { AuditoriaService } from '../../auditoria/auditoria.service';
import { ConexionCalendarioDto, InicioConexionCalendarioDto } from '../dto/calendario.dto';
import { ErrorIntegracionCalendario } from '../errores/error-integracion-calendario';
import { CalendarioRepository } from '../repositories/calendario.repository';
import { CifradoTokensService } from './cifrado-tokens.service';
import { generarCodeVerifier, generarState, sha256Hex, urlAutorizacionGoogle } from './pkce';
import { RevocacionCalendarioService } from './revocacion-calendario.service';

/** §4.1: el inicio OAuth vence a los 10 minutos y es de un solo uso. */
export const INICIO_OAUTH_TTL_MS = 10 * 60_000;

/** Las 4 variables OAuth se configuran juntas o no se configura ninguna. */
export function oauthGoogleHabilitado(c: Configuracion): boolean {
  return Boolean(
    c.googleClientId &&
    c.googleClientSecret &&
    c.googleCalendarRedirectUri &&
    c.googleCalendarFrontendResultUrl,
  );
}

/**
 * Estado, inicio y desconexión de la conexión Google Calendar del profesional
 * autenticado (anexo §4.1, §4.3, §4.4, §11). El permiso `integracion.conectar`
 * (alcance propio) lo verifica el guard; acá se exige el legajo vinculado.
 */
@Injectable()
export class ConexionCalendarioService {
  constructor(
    private readonly runner: TransactionRunner,
    private readonly repo: CalendarioRepository,
    private readonly cifrado: CifradoTokensService,
    private readonly revocacion: RevocacionCalendarioService,
    private readonly auditoria: AuditoriaService,
    private readonly configuracion: ConfiguracionService,
  ) {}

  private profesionalDeSesion(sesion: Sesion): string {
    if (!sesion.roles.includes('profesional') || !sesion.profesionalId)
      throw new ErrorDeDominio('PROFESIONAL_NO_VINCULADO');
    return sesion.profesionalId;
  }

  /** §4.3/§11: `desconectada` nunca se expone; el historial interno queda. */
  async estado(): Promise<ConexionCalendarioDto> {
    const sesion = contextoRequest.requerirSesion();
    const profesionalId = this.profesionalDeSesion(sesion);
    const conexion = await this.runner.runEnTenant((trx) =>
      this.repo.conexionVigentePorProfesional(trx, profesionalId),
    );
    if (!conexion) {
      return {
        estado: 'sin_conexion',
        cuentaEmail: null,
        conectadaEn: null,
        ultimoErrorCodigo: null,
      };
    }
    return {
      estado: conexion.estado === 'conectada' ? 'conectada' : 'requiere_reconexion',
      // Email solo al propio profesional (§4.3): nunca a auditoría ni a otros.
      cuentaEmail: conexion.emailCuenta,
      conectadaEn: conexion.conectadaEn,
      ultimoErrorCodigo: conexion.ultimoErrorCodigo,
    };
  }

  /**
   * §4.1: genera state (solo sha256 en base) + verifier PKCE (cifrado con la
   * misma envoltura de secretos, sujeto `inicio`), invalida inicios previos
   * no usados y devuelve la URL de autorización completa. `expiraEn` es el
   * vencimiento del inicio OAuth, no de la conexión (§11).
   */
  async iniciar(): Promise<InicioConexionCalendarioDto> {
    const sesion = contextoRequest.requerirSesion();
    const profesionalId = this.profesionalDeSesion(sesion);
    const configuracion = this.configuracion.obtener();
    if (!oauthGoogleHabilitado(configuracion)) {
      throw new ErrorIntegracionCalendario('INTEGRACION_DESHABILITADA');
    }

    const state = generarState();
    const codeVerifier = generarCodeVerifier();
    const inicioId = randomUUID();
    const expiraEn = new Date(Date.now() + INICIO_OAUTH_TTL_MS);
    const stateHash = sha256Hex(state);
    const tenantId = sesion.tenant.id;

    await this.runner.runEnTenant(async (trx) => {
      const vigente = await this.repo.conexionVigentePorProfesional(trx, profesionalId);
      if (vigente?.estado === 'conectada') {
        throw new ErrorIntegracionCalendario('INTEGRACION_YA_CONECTADA');
      }

      // §4.1.5: solo el último inicio queda válido; los anteriores no usados
      // y sus entradas del índice de ruteo se eliminan físicamente.
      await this.repo.invalidarInicios(trx, profesionalId);

      const secreto = this.cifrado.cifrar(codeVerifier, {
        tenantId,
        userId: sesion.userId,
        proveedor: 'google',
        tipo: 'pkce_verifier',
        sujetoTipo: 'inicio',
        sujetoId: inicioId,
      });
      await this.repo.insertarInicio(trx, {
        id: inicioId,
        userId: sesion.userId,
        profesionalId,
        stateHash,
        pkceVerifierCifrado: secreto.ciphertext,
        claveDatosEnvuelta: secreto.claveDatosEnvuelta,
        versionClave: secreto.versionClave,
        expiraEn: expiraEn.toISOString(),
      });
      // Índice público mínimo state_hash → tenant para el callback sin tenant.
      await this.repo.insertarRuteoInicio(trx, {
        stateHash,
        tenantId,
        expiraEn: expiraEn.toISOString(),
      });
      await this.auditoria.registrar(trx, {
        accion: 'integracion_calendario.iniciar',
        recursoTipo: 'oauth_inicio_calendario',
        recursoId: inicioId,
        detalle: { proveedor: 'google' },
      });
    });

    return {
      urlAutorizacion: urlAutorizacionGoogle({
        clientId: configuracion.googleClientId as string,
        redirectUri: configuracion.googleCalendarRedirectUri as string,
        state,
        codeVerifier,
      }),
      expiraEn: expiraEn.toISOString(),
    };
  }

  /**
   * §4.4: la desconexión es idempotente (204 siempre). La fila pasa a
   * `desconectada` y sus pendientes se cancelan en la misma transacción que
   * limpia `cuenta_google_id`/`email_cuenta`; después se intenta la revocación
   * del refresh token fuera de la transacción — el ciphertext nunca lo lee el
   * profesional, lo maneja el contexto sistema del servicio de revocación.
   * No borra el calendario ni los eventos ya copiados en Google (§4.4).
   */
  async desconectar(): Promise<void> {
    const sesion = contextoRequest.requerirSesion();
    const profesionalId = this.profesionalDeSesion(sesion);
    const tenantId = sesion.tenant.id;

    const conexionId = await this.runner.runEnTenant(async (trx) => {
      const vigente = await this.repo.conexionVigentePorProfesional(trx, profesionalId);
      if (!vigente) return null;
      await this.repo.desconectarConexion(trx, vigente.id);
      await this.auditoria.registrar(trx, {
        accion: 'integracion_calendario.desconectar',
        recursoTipo: 'conexion_calendario',
        recursoId: vigente.id,
        detalle: { proveedor: 'google', estado: 'desconectada' },
      });
      return vigente.id;
    });

    // Primer intento de revocación best effort; si falla, queda
    // revocacion_pendiente para el worker (máx. 24 h).
    if (conexionId) {
      try {
        await this.revocacion.revocarMaterial(tenantId, conexionId);
      } catch {
        // La revocación nunca hace fallar la desconexión (§4.4 best effort).
      }
    }
  }
}
