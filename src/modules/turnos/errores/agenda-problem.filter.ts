import { ArgumentsHost, Catch, ExceptionFilter } from '@nestjs/common';
import { contextoRequest } from '../../../common/contexto/contexto-request';
import { CODIGOS_AGENDA, ErrorAgenda } from './error-agenda';

type RespuestaHttp = {
  status: (n: number) => RespuestaHttp;
  contentType: (x: string) => RespuestaHttp;
  json: (x: unknown) => void;
};
type RequestHttp = { originalUrl: string; baseUrl?: string; route?: { path?: string } };

/**
 * Serializa ErrorAgenda como application/problem+json con el mismo contrato
 * que ProblemDetailsFilter (RN-0.19): nunca stack, SQL ni constraint. Solo se
 * registra en los controllers del módulo turnos; el resto de los errores los
 * sigue resolviendo el filtro global.
 */
@Catch(ErrorAgenda)
export class AgendaProblemFilter implements ExceptionFilter {
  catch(exception: ErrorAgenda, host: ArgumentsHost): void {
    const res = host.switchToHttp().getResponse<RespuestaHttp>();
    const req = host.switchToHttp().getRequest<RequestHttp>();
    const entrada = CODIGOS_AGENDA[exception.codigo];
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
