import { ArgumentsHost, Catch, ExceptionFilter, HttpException } from '@nestjs/common';
import { CATALOGO_ERRORES, CodigoError } from '../errors/catalogo-errores';
import { ErrorDeDominio } from '../errors/error-de-dominio';
import { ErrorDeBaseDeDatos } from '../../database/errores-base-de-datos';
import { contextoRequest } from '../contexto/contexto-request';

type RespuestaHttp = {
  status: (n: number) => RespuestaHttp;
  contentType: (x: string) => RespuestaHttp;
  json: (x: unknown) => void;
};
type RequestHttp = { originalUrl: string };
type ErrorValidacion = { campo: string; mensaje: string };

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

@Catch()
export class ProblemDetailsFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const res = host.switchToHttp().getResponse<RespuestaHttp>();
    const req = host.switchToHttp().getRequest<RequestHttp>();
    let codigo: CodigoError = 'ERROR_INTERNO';
    let detalle: string = CATALOGO_ERRORES.ERROR_INTERNO.titulo;
    let errores: ErrorValidacion[] | undefined;

    if (exception instanceof ErrorDeDominio) {
      codigo = exception.codigo;
      detalle = exception.detalle ?? CATALOGO_ERRORES[codigo].titulo;
    } else if (exception instanceof ErrorDeBaseDeDatos) {
      if (exception.codigo === '23505') codigo = 'CONFLICTO';
      else if (exception.codigo === '23503') codigo = 'REFERENCIA_INVALIDA';
      else if (exception.codigo === '42501') codigo = 'SIN_PERMISO';
      detalle = CATALOGO_ERRORES[codigo].titulo;
    } else if (exception instanceof HttpException) {
      codigo = codigoDeHttp(exception.getStatus());
      detalle = CATALOGO_ERRORES[codigo].titulo;
      if (codigo === 'SOLICITUD_INVALIDA') errores = erroresDeRespuesta(exception);
    }

    const status = CATALOGO_ERRORES[codigo].status;
    const requestId = contextoRequest.obtener()?.requestId ?? '';
    res
      .status(status)
      .contentType('application/problem+json')
      .json({
        type: `urn:problema:${codigo.toLowerCase()}`,
        title: CATALOGO_ERRORES[codigo].titulo,
        status,
        detail: detalle,
        instance: req.originalUrl.split('?')[0],
        codigo,
        requestId,
        ...(errores ? { errores } : {}),
      });
  }
}
