import { CanActivate, ExecutionContext, Inject, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AUTH_DRIVER, AuthDriver } from '../../modules/auth/drivers/auth-driver';
import { TransactionRunner } from '../../database/transaction-runner';
import { contextoRequest } from '../contexto/contexto-request';
import { ErrorDeDominio } from '../errors/error-de-dominio';
import { CLAVE_PUBLICO } from '../decorators/publico.decorator';
import { CLAVE_SOLO_AUTENTICADO } from '../decorators/solo-autenticado.decorator';
import { ROLES, Rol } from '../../modules/auth/roles';

type RequestHttp = { headers: Record<string, string | string[] | undefined> };
type MembresiaFila = {
  tenant_id: string;
  tenant_slug: string;
  tenant_nombre: string;
  rol: string;
  profesional_id: string | null;
};
type MembresiaAgrupada = {
  tenantId: string;
  slug: string;
  nombre: string;
  roles: Rol[];
  profesionalId: string | null;
};

/** Formato de slug de tenant: minúsculas, dígitos y guiones, sin guiones extremos. */
const FORMATO_SLUG = /^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/;

function agrupar(filas: MembresiaFila[]): MembresiaAgrupada[] {
  const porTenant = new Map<string, MembresiaAgrupada>();
  for (const fila of filas) {
    // Nunca se autoriza con metadata del token: los roles salen solo de
    // `membresias`, y cualquier rol fuera del enum `Rol` se descarta (RN-0.9).
    if (!ROLES.includes(fila.rol as Rol)) continue;
    const actual = porTenant.get(fila.tenant_id) ?? {
      tenantId: fila.tenant_id,
      slug: fila.tenant_slug,
      nombre: fila.tenant_nombre,
      roles: [],
      profesionalId: null,
    };
    if (!actual.roles.includes(fila.rol as Rol)) actual.roles.push(fila.rol as Rol);
    actual.profesionalId ??= fila.profesional_id;
    porTenant.set(fila.tenant_id, actual);
  }
  return [...porTenant.values()];
}

@Injectable()
export class AutenticacionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Inject(AUTH_DRIVER) private readonly auth: AuthDriver,
    private readonly runner: TransactionRunner,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    if (this.reflector.getAllAndOverride(CLAVE_PUBLICO, [ctx.getHandler(), ctx.getClass()]))
      return true;
    const soloAutenticado = this.reflector.getAllAndOverride<boolean>(CLAVE_SOLO_AUTENTICADO, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    const req = ctx.switchToHttp().getRequest<RequestHttp>();
    const crudo = req.headers.authorization;
    const header = typeof crudo === 'string' ? crudo : undefined;
    if (!header?.startsWith('Bearer ')) throw new ErrorDeDominio('NO_AUTENTICADO');
    let userId: string;
    try {
      userId = (await this.auth.verificar(header.slice(7))).userId;
    } catch {
      throw new ErrorDeDominio('NO_AUTENTICADO');
    }

    // Ruta @SoloAutenticado() (registro): alcanza con el token válido, tenga o
    // no membresía; el tenant destino viaja en el cuerpo, no en el selector.
    if (soloAutenticado) {
      const actual = contextoRequest.obtener();
      if (actual) actual.userIdAutenticado = userId;
      return true;
    }

    const filas = await this.runner.runSinTenant((trx) =>
      trx.query<MembresiaFila>('select * from app.membresias_de_usuario($1)', [userId]),
    );
    const membresias = agrupar(filas);
    const encabezadoSlug = req.headers['x-tenant-slug'];
    const slug = typeof encabezadoSlug === 'string' && encabezadoSlug ? encabezadoSlug : undefined;
    // `X-Tenant-Slug` es solo un selector: formato inválido es un error del
    // cliente (400), no una señal de que el tenant no existe (RN-0.8).
    if (slug && !FORMATO_SLUG.test(slug)) throw new ErrorDeDominio('SOLICITUD_INVALIDA');
    let elegida: MembresiaAgrupada | undefined;
    if (slug) {
      elegida = membresias.find((m) => m.slug === slug);
      if (!elegida) throw new ErrorDeDominio('SIN_PERMISO');
    } else {
      if (membresias.length > 1) throw new ErrorDeDominio('TENANT_REQUERIDO');
      elegida = membresias[0];
    }

    const actual = contextoRequest.obtener();
    if (!elegida) throw new ErrorDeDominio('SIN_PERMISO');

    if (actual) {
      actual.sesion = {
        userId,
        tenant: { id: elegida.tenantId, slug: elegida.slug, nombre: elegida.nombre },
        roles: elegida.roles,
        profesionalId: elegida.profesionalId,
      };
    }
    return true;
  }
}
