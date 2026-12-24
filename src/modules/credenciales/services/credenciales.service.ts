import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, randomBytes } from 'node:crypto';
import { contextoRequest, Sesion } from '../../../common/contexto/contexto-request';
import { ErrorDeDominio } from '../../../common/errors/error-de-dominio';
import { CursorService } from '../../../common/pagination/cursor.service';
import { Configuracion } from '../../../config/configuracion';
import { ErrorTenantSinSchema } from '../../../database/db-driver';
import { TransactionRunner } from '../../../database/transaction-runner';
import { AuditoriaService } from '../../auditoria/auditoria.service';
import { PermisosService } from '../../permisos/permisos.service';
import { CredencialDetalleDto } from '../dto/credencial-detalle.dto';
import { PaginaCredencialesDto } from '../dto/credencial-listado.dto';
import { VerificacionDto } from '../dto/verificacion.dto';
import {
  mapearCredencialDetalle,
  mapearCredencialResumenListado,
} from '../mappers/credencial.mapper';
import { CredencialesRepository } from '../repositories/credenciales.repository';

/** RN-1.8: el token del QR cumple este formato antes de tocar la base. */
export const FORMATO_TOKEN = /^[A-Za-z0-9_-]{43}$/;

/**
 * RN-1.6: 32 bytes aleatorios en base64url sin padding (43 caracteres,
 * 256 bits). Nunca derivado de matrícula, DNI ni id.
 */
export function generarTokenVerificacion(): string {
  return randomBytes(32).toString('base64url');
}

/**
 * Hash SHA-256 del token, en hex. Es lo único que se guarda en el índice
 * público `public.ruteo_credenciales` (ADR 0020): el token en claro jamás
 * sale del schema tenant.
 */
export function hashTokenVerificacion(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

type ConfiguracionTenant = Record<string, unknown> & {
  credencial?: { urlVerificacionBase?: unknown };
};

/**
 * RN-1.9 y D10: la base de verificación es una preferencia no secreta del
 * tenant. En producción exige https; fuera de producción se admite
 * http://localhost (con cualquier puerto). Sin query ni fragmento.
 * Si falta o es inválida: 422 CONFIGURACION_INCOMPLETA.
 */
export function validarUrlVerificacionBase(base: unknown, nodeEnv: string): string {
  const invalida = new ErrorDeDominio(
    'CONFIGURACION_INCOMPLETA',
    'La base de verificación de la credencial no está configurada o es inválida',
  );
  if (typeof base !== 'string' || base.length === 0) throw invalida;
  let url: URL;
  try {
    url = new URL(base);
  } catch {
    throw invalida;
  }
  if (url.search || url.hash) throw invalida;
  const esLocalhost = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
  if (url.protocol === 'https:') return base.replace(/\/+$/, '');
  if (url.protocol === 'http:' && esLocalhost && nodeEnv !== 'production')
    return base.replace(/\/+$/, '');
  throw invalida;
}

@Injectable()
export class CredencialesService {
  constructor(
    private readonly runner: TransactionRunner,
    private readonly repo: CredencialesRepository,
    private readonly auditoria: AuditoriaService,
    private readonly permisos: PermisosService,
    private readonly config: ConfigService,
    private readonly cursor: CursorService,
  ) {}

  private nodeEnv(): string {
    return this.config.get<Configuracion>('configuracion')?.nodeEnv ?? 'production';
  }

  private baseVerificacion(configuracion: ConfiguracionTenant): string {
    return validarUrlVerificacionBase(
      configuracion?.credencial?.urlVerificacionBase,
      this.nodeEnv(),
    );
  }

  /**
   * Alcance propio (matriz: profesional): solo puede operar sobre su propio
   * legajo. Con otro profesionalId se niega como en el resto del módulo.
   */
  private verificarAlcance(
    sesion: Sesion,
    profesionalId: string,
    permiso: 'credencial.leer' | 'credencial.emitir' | 'credencial.revocar',
  ): void {
    const alcance = this.permisos.alcanceDe(sesion.roles, permiso);
    if (alcance === 'propio' && sesion.profesionalId !== profesionalId) {
      throw new ErrorDeDominio('SIN_PERMISO');
    }
  }

  /**
   * La colección interna es solo para alcance general (`si`). El alcance
   * `propio` del profesional se ejerce en /v1/profesionales/yo/credencial,
   * igual que el listado de profesionales lo resuelve con /v1/profesionales/yo.
   */
  private exigirAlcanceInterno(sesion: Sesion): void {
    const permiso = sesion.permisos?.find((p) => p.codigo === 'credencial.leer');
    if (permiso?.alcance !== 'si') throw new ErrorDeDominio('SIN_PERMISO');
  }

  /**
   * Listado paginado de solo lectura para la galería de credenciales.
   * No registra evento de dominio: al igual que GET /v1/profesionales, la
   * lectura queda cubierta por la fila de solicitud de la auditoría global.
   */
  async listar(e: {
    q?: string;
    conCredencial?: boolean;
    limite: number;
    cursor?: string;
  }): Promise<PaginaCredencialesDto> {
    const sesion = contextoRequest.requerirSesion();
    this.exigirAlcanceInterno(sesion);
    if (e.cursor !== undefined && e.cursor.length === 0) {
      throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'Cursor inválido');
    }
    return this.runner.runEnTenant(async (trx) => {
      const decodificado = e.cursor ? this.cursor.decodificar(e.cursor) : null;
      const filas = await this.repo.listarResumen(trx, {
        tenantId: sesion.tenant.id,
        q: e.q,
        conCredencial: e.conCredencial,
        cursor: decodificado,
        limite: e.limite,
      });
      const hayMas = filas.length > e.limite;
      const datos = hayMas ? filas.slice(0, e.limite) : filas;
      const ultimo = datos[datos.length - 1];

      // La configuración solo se exige si la página realmente tiene una URL
      // que construir. Una página vacía o solo de profesionales sin credencial
      // sigue siendo útil aunque el tenant todavía no haya configurado la base.
      let base: string | null = null;
      if (datos.some((fila) => fila.tokenVerificacion !== null)) {
        const configuracion = (await this.repo.configuracionTenant(
          trx,
          sesion.tenant.id,
        )) as ConfiguracionTenant;
        base = this.baseVerificacion(configuracion);
      }

      return {
        datos: datos.map((fila) => mapearCredencialResumenListado(fila, base)),
        siguienteCursor:
          hayMas && ultimo
            ? this.cursor.codificar(ultimo.nombreCompleto, ultimo.profesionalId)
            : null,
      };
    });
  }

  /** HU-1.13: datos para imprimir la credencial vigente de un legajo. */
  async obtener(profesionalId: string): Promise<CredencialDetalleDto> {
    const sesion = contextoRequest.requerirSesion();
    this.verificarAlcance(sesion, profesionalId, 'credencial.leer');
    return this.runner.runEnTenant(async (trx) => {
      const vigente = await this.repo.buscarVigenteConLegajo(trx, profesionalId);
      if (!vigente) throw new ErrorDeDominio('NO_ENCONTRADO');
      const configuracion = (await this.repo.configuracionTenant(
        trx,
        sesion.tenant.id,
      )) as ConfiguracionTenant;
      const base = this.baseVerificacion(configuracion);
      return mapearCredencialDetalle(vigente, base);
    });
  }

  /** HU-1.15: credencial propia; el profesional sale del contexto, nunca de un parámetro (RN-1.10). */
  async obtenerPropia(): Promise<CredencialDetalleDto> {
    const sesion = contextoRequest.requerirSesion();
    if (!sesion.profesionalId) throw new ErrorDeDominio('PROFESIONAL_NO_VINCULADO');
    const profesionalId = sesion.profesionalId;
    return this.runner.runEnTenant(async (trx) => {
      const vigente = await this.repo.buscarVigenteConLegajo(trx, profesionalId);
      if (!vigente) throw new ErrorDeDominio('NO_ENCONTRADO');
      const configuracion = (await this.repo.configuracionTenant(
        trx,
        sesion.tenant.id,
      )) as ConfiguracionTenant;
      const base = this.baseVerificacion(configuracion);
      return mapearCredencialDetalle(vigente, base);
    });
  }

  /**
   * HU-1.7 y RN-1.5: la emisión revoca la vigente y crea la nueva en la
   * misma transacción. Auditoría de ambos eventos, nunca con el token.
   * En la misma transacción se actualiza el índice público de ruteo:
   * revoca la entrada anterior e inserta hash(token) → tenant/credencial.
   */
  async emitir(profesionalId: string): Promise<CredencialDetalleDto> {
    const sesion = contextoRequest.requerirSesion();
    this.verificarAlcance(sesion, profesionalId, 'credencial.emitir');
    return this.runner.runEnTenant(async (trx) => {
      const existe = await this.repo.existeProfesional(trx, profesionalId);
      if (!existe) throw new ErrorDeDominio('NO_ENCONTRADO');
      const documentosFaltantes = await this.repo.tiposObligatoriosSinAprobar(
        trx,
        sesion.tenant.id,
        profesionalId,
      );
      if (documentosFaltantes.length) {
        throw new ErrorDeDominio('DOCUMENTACION_INCOMPLETA', undefined, { documentosFaltantes });
      }
      const configuracion = (await this.repo.configuracionTenant(
        trx,
        sesion.tenant.id,
      )) as ConfiguracionTenant;
      const base = this.baseVerificacion(configuracion);

      const anteriorId = await this.repo.revocarVigente(trx, profesionalId);
      if (anteriorId) {
        await this.repo.marcarRuteoRevocado(trx, anteriorId);
        await this.auditoria.registrar(trx, {
          accion: 'credencial.revocar',
          recursoTipo: 'credencial',
          recursoId: anteriorId,
        });
      }
      const token = generarTokenVerificacion();
      const nueva = await this.repo.insertar(trx, { profesionalId, token });
      await this.repo.insertarRuteo(trx, {
        tokenHash: hashTokenVerificacion(token),
        tenantId: sesion.tenant.id,
        credencialId: nueva.id,
      });
      await this.auditoria.registrar(trx, {
        accion: 'credencial.emitir',
        recursoTipo: 'credencial',
        recursoId: nueva.id,
      });
      return mapearCredencialDetalle(nueva, base);
    });
  }

  /** Revocación explícita (RN-1.14: auditada). */
  async revocar(profesionalId: string): Promise<void> {
    const sesion = contextoRequest.requerirSesion();
    this.verificarAlcance(sesion, profesionalId, 'credencial.revocar');
    await this.runner.runEnTenant(async (trx) => {
      const existe = await this.repo.existeProfesional(trx, profesionalId);
      if (!existe) throw new ErrorDeDominio('NO_ENCONTRADO');
      const revocadaId = await this.repo.revocarVigente(trx, profesionalId);
      if (!revocadaId) throw new ErrorDeDominio('NO_ENCONTRADO');
      await this.repo.marcarRuteoRevocado(trx, revocadaId);
      await this.auditoria.registrar(trx, {
        accion: 'credencial.revocar',
        recursoTipo: 'credencial',
        recursoId: revocadaId,
      });
    });
  }

  /**
   * HU-1.8 y RN-1.8: formato inválido, desconocido y revocado responden el
   * mismo 404 con cuerpo uniforme. El formato se valida antes de ir a la
   * base; el índice público de ruteo (`public.ruteo_credenciales`, control
   * plane) ubica el tenant por hash del token sin exponerlo; recién
   * entonces la función `verificar_credencial` del schema tenant devuelve
   * las cuatro columnas públicas minimizadas.
   */
  async verificar(token: string): Promise<VerificacionDto> {
    if (!FORMATO_TOKEN.test(token)) throw new ErrorDeDominio('NO_ENCONTRADO');
    const tokenHash = hashTokenVerificacion(token);
    const tenantId = await this.runner.runSinTenant((trx) =>
      this.repo.tenantIdPorTokenHash(trx, tokenHash),
    );
    // Inexistente y revocada se responden igual: no se revela cuál fue.
    if (!tenantId) throw new ErrorDeDominio('NO_ENCONTRADO');
    try {
      return await this.runner.runEnTenantId(tenantId, async (trx) => {
        const fila = await this.repo.verificarPorToken(trx, token);
        if (!fila) throw new ErrorDeDominio('NO_ENCONTRADO');
        return {
          nombreCompleto: fila.nombre_completo,
          matricula: fila.matricula,
          habilitado: fila.habilitado,
          tenantNombre: fila.tenant_nombre,
        };
      });
    } catch (error) {
      // Si el tenant está suspendido o sin schema activo, el token existente no
      // puede delatarse con un 503 distinto: RN-1.8 exige el mismo 404 uniforme.
      if (error instanceof ErrorTenantSinSchema) throw new ErrorDeDominio('NO_ENCONTRADO');
      throw error;
    }
  }
}
