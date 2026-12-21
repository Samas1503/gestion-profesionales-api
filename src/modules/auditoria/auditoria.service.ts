import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { DB_DRIVER, DbDriver, Trx } from '../../database/db-driver';
import { contextoRequest, Sesion } from '../../common/contexto/contexto-request';
import { AuditoriaRepository } from './auditoria.repository';
import { ENMASCARADO, esCampoAuditable } from './campos-auditables';

export type EntradaAuditoriaDominio = {
  accion: string;
  recursoTipo: string;
  recursoId: string | null;
  detalle?: Record<string, unknown>;
  antes?: Record<string, unknown> | null;
  despues?: Record<string, unknown> | null;
};

export type EntradaAuditoriaSolicitud = {
  accion: string;
  recursoTipo: string;
  recursoId: string | null;
  metodo: string;
  ruta: string;
  status: number;
  resultado: 'exito' | 'denegado' | 'fallido' | 'error';
  ip: string | null;
  userAgent: string | null;
  requestId: string | null;
};

/** Diff con lista blanca: valores solo de campos auditables, el resto «enmascarado». */
export function calcularDiff(
  recursoTipo: string,
  antes?: Record<string, unknown> | null,
  despues?: Record<string, unknown> | null,
): Record<string, unknown> | undefined {
  if (!antes && !despues) return undefined;
  const diff: Record<string, unknown> = {};
  const claves = new Set([...Object.keys(antes ?? {}), ...Object.keys(despues ?? {})]);
  for (const campo of claves) {
    const a = antes?.[campo];
    const d = despues?.[campo];
    if (JSON.stringify(a ?? null) === JSON.stringify(d ?? null)) continue;
    if (esCampoAuditable(recursoTipo, campo)) {
      diff[campo] = { antes: a ?? null, despues: d ?? null };
    } else {
      diff[campo] = ENMASCARADO;
    }
  }
  return Object.keys(diff).length ? diff : undefined;
}

type ContextoConAccion = { accionEventoAuth?: string };

@Injectable()
export class AuditoriaService {
  private readonly logger = new Logger(AuditoriaService.name);

  constructor(
    private readonly repo: AuditoriaRepository,
    @Optional() @Inject(DB_DRIVER) private readonly driver?: DbDriver,
  ) {}

  /** La cadena de hash sale de AUDITORIA_CADENA_HASH (default true). */
  private cadenaHash(): boolean {
    return process.env.AUDITORIA_CADENA_HASH !== 'false';
  }

  /**
   * Fila de dominio: va en la misma transacción (trx) que la escritura de
   * negocio. Compatible con el contrato anterior (sin antes/despues no hay diff).
   */
  async registrar(trx: Trx, e: EntradaAuditoriaDominio): Promise<string> {
    const ctx = contextoRequest.obtener();
    return this.repo.registrar(trx, {
      origen: 'dominio',
      accion: e.accion,
      recursoTipo: e.recursoTipo,
      recursoId: e.recursoId,
      requestId: ctx?.requestId ?? null,
      ip: ctx?.ip ?? null,
      userAgent: ctx?.userAgent ?? null,
      detalle: e.detalle ?? {},
      diff: calcularDiff(e.recursoTipo, e.antes, e.despues) ?? null,
      cadenaHash: this.cadenaHash(),
    });
  }

  /**
   * Marca la acción de la fila de solicitud actual con un evento de
   * autenticación (no genera una fila extra). Lo usan los handlers de auth.
   */
  registrarEventoAuth(
    accion:
      | 'auth.login'
      | 'auth.login_fallido'
      | 'auth.logout'
      | 'auth.password_cambiada'
      | 'auth.password_inicial_mantenida',
    _userId?: string,
  ): void {
    const ctx = contextoRequest.obtener();
    if (ctx) (ctx as ContextoConAccion).accionEventoAuth = accion;
  }

  /** Acción de evento de auth marcada en el contexto, si la hubiera. */
  accionEventoAuthActual(): string | undefined {
    return (contextoRequest.obtener() as ContextoConAccion | undefined)?.accionEventoAuth;
  }

  /**
   * Fila de solicitud en una transacción propia, al terminar la respuesta.
   * Con sesión usa el tenant de la sesión; sin sesión usa el tenant resuelto
   * por slug si lo hubiera; si no, tenant null. Nunca rompe la respuesta.
   */
  async registrarSolicitud(
    e: EntradaAuditoriaSolicitud,
    sesion: Sesion | undefined,
    tenantIdPorSlug: string | null,
  ): Promise<void> {
    if (!this.driver) return;
    try {
      const settings = sesion
        ? {
            tenantId: sesion.tenant.id,
            userId: sesion.userId,
            roles: sesion.roles as readonly string[],
            profesionalId: sesion.profesionalId,
          }
        : {
            tenantId: tenantIdPorSlug,
            userId: null,
            roles: [] as readonly string[],
            profesionalId: null,
          };
      await this.driver.transaccion(settings, (trx) =>
        this.repo.registrar(trx, {
          origen: 'solicitud',
          accion: e.accion,
          recursoTipo: e.recursoTipo,
          recursoId: e.recursoId,
          requestId: e.requestId,
          metodo: e.metodo,
          ruta: e.ruta,
          status: e.status,
          resultado: e.resultado,
          ip: e.ip,
          userAgent: e.userAgent,
          cadenaHash: this.cadenaHash(),
        }),
      );
    } catch (error) {
      // Sin datos personales en el log: solo el error de base.
      this.logger.error(
        `No se pudo registrar la fila de auditoría de solicitud: ${(error as Error).message}`,
      );
    }
  }

  /** Resuelve el tenant de un slug público en una transacción sin tenant. */
  async tenantIdPorSlug(slug: string): Promise<string | null> {
    if (!this.driver) return null;
    try {
      return await this.driver.transaccion(
        { tenantId: null, userId: null, roles: [], profesionalId: null },
        async (trx) => {
          const filas = await trx.query<{ tenant_id_por_slug: string | null }>(
            'select app.tenant_id_por_slug($1) as tenant_id_por_slug',
            [slug],
          );
          return filas[0]?.tenant_id_por_slug ?? null;
        },
      );
    } catch {
      return null;
    }
  }
}
