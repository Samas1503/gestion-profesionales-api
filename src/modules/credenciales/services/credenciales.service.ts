import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomBytes } from 'node:crypto';
import { contextoRequest, Sesion } from '../../../common/contexto/contexto-request';
import { ErrorDeDominio } from '../../../common/errors/error-de-dominio';
import { Configuracion } from '../../../config/configuracion';
import { TransactionRunner } from '../../../database/transaction-runner';
import { AuditoriaService } from '../../auditoria/auditoria.service';
import { PermisosService } from '../../permisos/permisos.service';
import { CredencialDetalleDto } from '../dto/credencial-detalle.dto';
import { VerificacionDto } from '../dto/verificacion.dto';
import { mapearCredencialDetalle } from '../mappers/credencial.mapper';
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
  private verificarAlcance(sesion: Sesion, profesionalId: string): void {
    const alcance = this.permisos.alcanceDe(sesion.roles, 'credencial.leer');
    if (alcance === 'propio' && sesion.profesionalId !== profesionalId) {
      throw new ErrorDeDominio('SIN_PERMISO');
    }
  }

  /** HU-1.13: datos para imprimir la credencial vigente de un legajo. */
  async obtener(profesionalId: string): Promise<CredencialDetalleDto> {
    const sesion = contextoRequest.requerirSesion();
    this.verificarAlcance(sesion, profesionalId);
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
   */
  async emitir(profesionalId: string): Promise<CredencialDetalleDto> {
    const sesion = contextoRequest.requerirSesion();
    this.verificarAlcance(sesion, profesionalId);
    return this.runner.runEnTenant(async (trx) => {
      const existe = await this.repo.existeProfesional(trx, profesionalId);
      if (!existe) throw new ErrorDeDominio('NO_ENCONTRADO');
      const configuracion = (await this.repo.configuracionTenant(
        trx,
        sesion.tenant.id,
      )) as ConfiguracionTenant;
      const base = this.baseVerificacion(configuracion);

      const anteriorId = await this.repo.revocarVigente(trx, profesionalId);
      if (anteriorId) {
        await this.auditoria.registrar(trx, {
          accion: 'credencial.revocar',
          recursoTipo: 'credencial',
          recursoId: anteriorId,
        });
      }
      const token = generarTokenVerificacion();
      const nueva = await this.repo.insertar(trx, { profesionalId, token });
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
    this.verificarAlcance(sesion, profesionalId);
    await this.runner.runEnTenant(async (trx) => {
      const existe = await this.repo.existeProfesional(trx, profesionalId);
      if (!existe) throw new ErrorDeDominio('NO_ENCONTRADO');
      const revocadaId = await this.repo.revocarVigente(trx, profesionalId);
      if (!revocadaId) throw new ErrorDeDominio('NO_ENCONTRADO');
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
   * base; la consulta usa la función SECURITY DEFINER en runSinTenant, que
   * devuelve solo las cuatro columnas públicas minimizadas.
   */
  async verificar(token: string): Promise<VerificacionDto> {
    if (!FORMATO_TOKEN.test(token)) throw new ErrorDeDominio('NO_ENCONTRADO');
    return this.runner.runSinTenant(async (trx) => {
      const filas = await trx.query<{
        nombre_completo: string;
        matricula: string;
        habilitado: boolean;
        tenant_nombre: string;
      }>('select * from app.verificar_credencial($1)', [token]);
      const fila = filas[0];
      if (!fila) throw new ErrorDeDominio('NO_ENCONTRADO');
      return {
        nombreCompleto: fila.nombre_completo,
        matricula: fila.matricula,
        habilitado: fila.habilitado,
        tenantNombre: fila.tenant_nombre,
      };
    });
  }
}
