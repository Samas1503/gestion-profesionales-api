import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import { CATALOGO_ERRORES, CodigoError } from '../errors/catalogo-errores';
import { ErrorDeDominio } from '../errors/error-de-dominio';
import { ErrorDeBaseDeDatos } from '../../database/errores-base-de-datos';
import { ErrorTenantSinSchema } from '../../database/db-driver';
import { contextoRequest } from '../contexto/contexto-request';
import { RETRY_AFTER_SEGUNDOS } from '../limites/retry-after';

type RespuestaHttp = {
  status: (n: number) => RespuestaHttp;
  contentType: (x: string) => RespuestaHttp;
  setHeader?: (n: string, v: string) => void;
  json: (x: unknown) => void;
};
type RequestHttp = { originalUrl: string; baseUrl?: string; route?: { path?: string } };
type ErrorValidacion = { campo: string; mensaje: string };

const logger = new Logger('ProblemDetailsFilter');

function erroresDeRespuesta(exception: HttpException): ErrorValidacion[] | undefined {
  const response = exception.getResponse() as { errores?: unknown } | string;
  if (typeof response === 'string' || !Array.isArray(response.errores)) return undefined;
  return response.errores.filter(
    (x): x is ErrorValidacion =>
      typeof x === 'object' &&
      x !== null &&
      typeof (x as ErrorValidacion).campo === 'string' &&
      typeof (x as ErrorValidacion).mensaje === 'string',
  );
}

function codigoDeHttp(status: number): CodigoError {
  if (status === 400) return 'SOLICITUD_INVALIDA';
  if (status === 401) return 'NO_AUTENTICADO';
  if (status === 403) return 'SIN_PERMISO';
  if (status === 404) return 'NO_ENCONTRADO';
  if (status === 409) return 'CONFLICTO';
  if (status === 413) return 'CUERPO_DEMASIADO_GRANDE';
  if (status === 415) return 'TIPO_DE_CONTENIDO_NO_SOPORTADO';
  if (status === 428) return 'IDEMPOTENCIA_REQUERIDA';
  if (status === 429) return 'DEMASIADAS_SOLICITUDES';
  if (status === 501) return 'NO_IMPLEMENTADO';
  if (status === 503) return 'SERVICIO_NO_DISPONIBLE';
  return 'ERROR_INTERNO';
}

/**
 * RN-0.19: mapeo explícito de códigos Postgres. Nunca expone stack, SQL,
 * constraint ni el valor recibido: el detalle sale solo del catálogo.
 */
export function codigoDeBaseDeDatos(codigoPg: string): CodigoError {
  if (codigoPg === '23P01') return 'CONFLICTO';
  if (codigoPg === '23505') return 'CONFLICTO';
  if (codigoPg === '23503') return 'REFERENCIA_INVALIDA';
  if (codigoPg === '23514') return 'SOLICITUD_INVALIDA';
  if (codigoPg === '42501') return 'SIN_PERMISO';
  if (codigoPg === '57014') return 'SERVICIO_NO_DISPONIBLE';
  // Clase 08: errores de conexión; 57P01/57P03: apagado o administración del servidor.
  if (codigoPg.startsWith('08') || codigoPg === '57P01' || codigoPg === '57P03') {
    return 'SERVICIO_NO_DISPONIBLE';
  }
  return 'ERROR_INTERNO';
}

type ErrorConStatus = { status?: unknown; statusCode?: unknown };

function statusNumerico(exception: unknown): number | undefined {
  const candidato = exception as ErrorConStatus;
  const valor = candidato?.status ?? candidato?.statusCode;
  return typeof valor === 'number' && valor >= 400 && valor < 600 ? valor : undefined;
}

@Catch()
export class ProblemDetailsFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const res = host.switchToHttp().getResponse<RespuestaHttp>();
    const req = host.switchToHttp().getRequest<RequestHttp>();
    let codigo: CodigoError = 'ERROR_INTERNO';
    let detalle: string = CATALOGO_ERRORES.ERROR_INTERNO.titulo;
    let errores: ErrorValidacion[] | undefined;
    let extensiones: Record<string, unknown> | undefined;

    if (exception instanceof ErrorDeDominio) {
      codigo = exception.codigo;
      detalle = exception.detalle ?? CATALOGO_ERRORES[codigo].titulo;
      extensiones = exception.extensiones;
    } else if (exception instanceof ErrorTenantSinSchema) {
      // La institución existe pero su schema no está activo/provisionado: es una
      // condición operativa transitoria o de administración, no un error del cliente.
      codigo = 'SERVICIO_NO_DISPONIBLE';
      detalle = CATALOGO_ERRORES[codigo].titulo;
    } else if (exception instanceof ErrorDeBaseDeDatos) {
      codigo = codigoDeBaseDeDatos(exception.codigo);
      detalle = CATALOGO_ERRORES[codigo].titulo;
      if (codigo === 'SIN_PERMISO') {
        // RN-0.19: 42501 se registra como warn sin SQL ni datos, puede indicar abuso.
        logger.warn(
          `42501 denegado por política de base de datos en ${req.originalUrl.split('?')[0]}`,
        );
      }
    } else if (exception instanceof HttpException) {
      codigo = codigoDeHttp(exception.getStatus());
      detalle = CATALOGO_ERRORES[codigo].titulo;
      if (codigo === 'SOLICITUD_INVALIDA') errores = erroresDeRespuesta(exception);
    } else if (statusNumerico(exception) !== undefined) {
      // Errores de body-parser (entity.too.large y similares) llegan con status numérico.
      codigo = codigoDeHttp(statusNumerico(exception) as number);
      detalle = CATALOGO_ERRORES[codigo].titulo;
    }

    const status = CATALOGO_ERRORES[codigo].status;
    const requestId = contextoRequest.obtener()?.requestId ?? '';
    if (status === 429) res.setHeader?.('Retry-After', String(RETRY_AFTER_SEGUNDOS));
    res
      .status(status)
      .contentType('application/problem+json')
      .json({
        type: `urn:problema:${codigo.toLowerCase()}`,
        title: CATALOGO_ERRORES[codigo].titulo,
        status,
        detail: detalle,
        // Plantilla de la ruta, nunca la URL cruda: no devuelve tokens ni ids (404 uniforme, RN-1.8).
        instance: req.route?.path ? `${req.baseUrl ?? ''}${req.route.path}` : '(sin ruta)',
        codigo,
        requestId,
        ...(errores ? { errores } : {}),
        ...(extensiones ?? {}),
      });
  }
}
