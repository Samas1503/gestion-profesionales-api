import { ArgumentsHost, Catch, ExceptionFilter } from '@nestjs/common';
import { contextoRequest } from '../../../common/contexto/contexto-request';
import {
  CODIGOS_INTEGRACION_CALENDARIO,
  ErrorIntegracionCalendario,
} from './error-integracion-calendario';

type RespuestaHttp = {
  status: (n: number) => RespuestaHttp;
  contentType: (x: string) => RespuestaHttp;
  json: (x: unknown) => void;
};
type RequestHttp = { originalUrl: string; baseUrl?: string; route?: { path?: string } };

/**
 * Serializa ErrorIntegracionCalendario como application/problem+json con el
 * mismo contrato que ProblemDetailsFilter: nunca stack, SQL ni datos del flujo
 * OAuth. Solo se registra en el controller del módulo; el callback OAuth nunca
 * devuelve Problem Details porque termina en redirect (anexo §11).
 */
@Catch(ErrorIntegracionCalendario)
export class CalendarioProblemFilter implements ExceptionFilter {
  catch(exception: ErrorIntegracionCalendario, host: ArgumentsHost): void {
    const res = host.switchToHttp().getResponse<RespuestaHttp>();
    const req = host.switchToHttp().getRequest<RequestHttp>();
    const entrada = CODIGOS_INTEGRACION_CALENDARIO[exception.codigo];
    const status = entrada.status;
    res
      .status(status)
      .contentType('application/problem+json')
      .json({
        type: `urn:problema:${exception.codigo.toLowerCase()}`,
        title: entrada.titulo,
        status,
        detail: exception.detalle ?? entrada.titulo,
        instance: req.route?.path ? `${req.baseUrl ?? ''}${req.route.path}` : '(sin ruta)',
        codigo: exception.codigo,
        requestId: contextoRequest.obtener()?.requestId ?? '',
      });
  }
}
