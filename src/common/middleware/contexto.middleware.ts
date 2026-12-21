import { Injectable, Logger, NestMiddleware } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { contextoRequest } from '../contexto/contexto-request';
import { CATALOGO_ERRORES } from '../errors/catalogo-errores';

const UUIDV4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const METODOS_CON_CUERPO = new Set(['POST', 'PATCH', 'PUT']);
const logger = new Logger('Request');

type RequestHttp = {
  method: string;
  headers: Record<string, string | string[] | undefined>;
  originalUrl: string;
  ip?: string;
  baseUrl?: string;
  route?: { path?: string | string[] };
};
type ResponseHttp = {
  setHeader: (n: string, v: string) => void;
  status: (n: number) => ResponseHttp;
  contentType: (v: string) => ResponseHttp;
  json: (x: unknown) => void;
  on: (evento: string, fn: () => void) => void;
  statusCode: number;
};
type NextFunction = () => void;

/**
 * RN-0.25: POST/PATCH/PUT con cuerpo admiten application/json.
 * Excepción explícita: POST /v1/archivos acepta multipart/form-data porque es
 * la única forma estándar de subir binarios. El webhook de la etapa 2 podrá
 * declarar otra excepción con body crudo (TODO(etapa-2)).
 */
function tipoDeContenidoInvalido(req: RequestHttp): boolean {
  if (!METODOS_CON_CUERPO.has(req.method)) return false;
  const transferEncoding = req.headers['transfer-encoding'];
  const contentLength = Number(req.headers['content-length'] ?? 0);
  const tieneCuerpo = transferEncoding !== undefined || contentLength > 0;
  if (!tieneCuerpo) return false;
  const contentType = req.headers['content-type'];
  const valor = Array.isArray(contentType) ? contentType[0] : contentType;
  if (typeof valor !== 'string') return true;
  const normalizado = valor.toLowerCase();
  const ruta = req.originalUrl.split('?')[0];
  const esSubidaArchivos =
    req.method === 'POST' &&
    ruta === '/v1/archivos' &&
    normalizado.startsWith('multipart/form-data; boundary=');
  if (esSubidaArchivos) return false;
  return !normalizado.startsWith('application/json');
}

/** Ruta plantilla de Express, nunca la URL cruda: en la URL pueden viajar tokens (RN-0.20). */
function rutaPlantilla(req: RequestHttp): string {
  const path = req.route?.path;
  const plantilla = Array.isArray(path) ? path.join('|') : path;
  if (!plantilla) return '<sin-ruta>';
  const base = req.baseUrl && req.baseUrl !== '/' ? req.baseUrl : '';
  return `${base}${plantilla}`;
}

@Injectable()
export class ContextoMiddleware implements NestMiddleware {
  use(req: RequestHttp, res: ResponseHttp, next: NextFunction) {
    const h = req.headers['x-request-id'];
    const requestId = typeof h === 'string' && UUIDV4.test(h) ? h : randomUUID();
    res.setHeader('X-Request-Id', requestId);
    const agenteCrudo = req.headers['user-agent'];
    const agente = Array.isArray(agenteCrudo) ? agenteCrudo[0] : agenteCrudo;
    const inicio = process.hrtime.bigint();
    contextoRequest.run(
      {
        requestId,
        ip: req.ip,
        userAgent: typeof agente === 'string' ? agente.slice(0, 300) : undefined,
      },
      () => {
        // 415 antes de cualquier guard o pipe: el filtro de excepciones no alcanza al middleware.
        if (tipoDeContenidoInvalido(req)) {
          const codigo = 'TIPO_DE_CONTENIDO_NO_SOPORTADO' as const;
          res
            .status(CATALOGO_ERRORES[codigo].status)
            .contentType('application/problem+json')
            .json({
              type: `urn:problema:${codigo.toLowerCase()}`,
              title: CATALOGO_ERRORES[codigo].titulo,
              status: CATALOGO_ERRORES[codigo].status,
              detail: CATALOGO_ERRORES[codigo].titulo,
              instance: req.originalUrl.split('?')[0],
              codigo,
              requestId,
            });
          registrarLog(req, res, inicio);
          return;
        }
        res.on('finish', () => registrarLog(req, res, inicio));
        next();
      },
    );
  }
}

/** RN-0.20: una línea JSON por request, sin cuerpos, query, tokens ni datos personales. */
function registrarLog(req: RequestHttp, res: ResponseHttp, inicio: bigint): void {
  const duracionMs = Math.round(Number(process.hrtime.bigint() - inicio) / 1e6);
  const ctx = contextoRequest.obtener();
  const linea = {
    metodo: req.method,
    ruta: rutaPlantilla(req),
    status: res.statusCode,
    duracionMs,
    requestId: ctx?.requestId ?? '',
    tenantId: ctx?.sesion?.tenant.id ?? null,
    userId: ctx?.sesion?.userId ?? null,
  };
  logger.log(JSON.stringify(linea));
}
