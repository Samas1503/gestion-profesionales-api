import { Injectable, NestMiddleware } from '@nestjs/common';
import { contextoRequest, ContextoRequest } from '../../common/contexto/contexto-request';
import { AuditoriaService } from './auditoria.service';
import { derivarAccion, resultadoPorStatus } from './derivacion-accion';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const RUTAS_EXCLUIDAS = [/^\/health/, /^\/docs/, /^\/reference/];

type RequestHttp = {
  method: string;
  path: string;
  ip?: string;
  params?: Record<string, string>;
  headers: Record<string, string | string[] | undefined>;
  route?: { path?: string | string[] };
};
type ResponseHttp = {
  statusCode: number;
  locals?: Record<string, unknown>;
  on(evento: 'finish', cb: () => void): void;
  getHeader(nombre: string): unknown;
};
type NextFunction = () => void;

type ContextoConAccion = ContextoRequest & { accionEventoAuth?: string };

function plantillaDeRuta(req: RequestHttp): string | null {
  const cruda = req.route?.path;
  if (!cruda) return null;
  const plano = Array.isArray(cruda) ? cruda.join('') : cruda;
  return typeof plano === 'string' && plano ? plano : null;
}

function primerParametroUuid(params: Record<string, string> | undefined): string | null {
  for (const valor of Object.values(params ?? {})) if (UUID.test(valor)) return valor;
  return null;
}

/**
 * Capa 1 de la auditoría global: una fila por request HTTP al terminar la
 * respuesta (`res.on('finish')`), incluidas las rechazadas por guards,
 * throttler, validación y rutas inexistentes. Si la escritura falla se
 * loguea sin datos personales y no cambia la respuesta.
 */
@Injectable()
export class AuditoriaSolicitudMiddleware implements NestMiddleware {
  constructor(private readonly auditoria: AuditoriaService) {}

  use(req: RequestHttp, res: ResponseHttp, next: NextFunction): void {
    // Se captura la referencia del contexto dentro del ALS: los guards lo
    // mutan después (sesión) y el objeto es el mismo.
    const capturado = contextoRequest.obtener() as ContextoConAccion | undefined;
    res.on('finish', () => {
      void this.registrar(req, res, capturado);
    });
    next();
  }

  private async registrar(
    req: RequestHttp,
    res: ResponseHttp,
    capturado: ContextoConAccion | undefined,
  ): Promise<void> {
    try {
      if (req.method === 'OPTIONS') return;
      if (RUTAS_EXCLUIDAS.some((re) => re.test(req.path ?? ''))) return;
      const locals = res.locals ?? {};
      if (locals.sinAuditoria) return;

      // Si el ALS sigue vivo al emitirse finish, se prefiere el contexto
      // capturado por referencia (los guards lo mutaron dentro del ALS).
      const ctx = capturado ?? (contextoRequest.obtener() as ContextoConAccion | undefined);
      const status = res.statusCode;
      const plantilla = plantillaDeRuta(req);
      const ruta = plantilla ?? '(sin ruta)';
      const params = req.params ?? {};
      const derivada = derivarAccion(plantilla ?? req.path ?? '/', req.method, params);

      let accion: string;
      const marcada =
        ctx?.accionEventoAuth ??
        (typeof locals.accionAuditoria === 'string' ? locals.accionAuditoria : undefined);
      if (marcada) accion = marcada;
      else if (status === 401) accion = 'auth.token_invalido';
      else if (status === 403) accion = 'auth.acceso_denegado';
      else accion = derivada.accion;

      const agenteCrudo = req.headers['user-agent'];
      const userAgent = typeof agenteCrudo === 'string' ? agenteCrudo.slice(0, 300) : null;
      const encabezadoRequestId = res.getHeader('x-request-id');
      const requestId =
        ctx?.requestId ?? (typeof encabezadoRequestId === 'string' ? encabezadoRequestId : null);

      // Tenant: el de la sesión; si no hay sesión y la ruta tiene
      // :tenantSlug, el tenant resuelto por slug; si no, null.
      let tenantIdPorSlug: string | null = null;
      const sesion = ctx?.sesion;
      if (!sesion && plantilla?.includes(':tenantSlug')) {
        const slug = params.tenantSlug;
        if (slug) tenantIdPorSlug = await this.auditoria.tenantIdPorSlug(slug);
      }

      await this.auditoria.registrarSolicitud(
        {
          accion,
          recursoTipo: derivada.recurso,
          recursoId: primerParametroUuid(params),
          metodo: req.method,
          ruta,
          status,
          resultado: resultadoPorStatus(status),
          ip: req.ip ?? null,
          userAgent,
          requestId,
        },
        sesion,
        tenantIdPorSlug,
      );
    } catch {
      // La auditoría nunca cambia la respuesta; el error ya se loguea en el service.
    }
  }
}
