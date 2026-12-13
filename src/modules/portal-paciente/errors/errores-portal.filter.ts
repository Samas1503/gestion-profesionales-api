import { ArgumentsHost, Catch, ExceptionFilter } from '@nestjs/common';
import { contextoRequest } from '../../../common/contexto/contexto-request';
import { ERRORES_PORTAL, ErrorDePortal } from './errores-portal';

type RespuestaHttp = {
  status: (n: number) => RespuestaHttp;
  contentType: (x: string) => RespuestaHttp;
  json: (x: unknown) => void;
};
type RequestHttp = { originalUrl: string; baseUrl?: string; route?: { path?: string } };

/**
 * Filtro acotado a los controllers del portal del paciente (@UseFilters en el
 * controller): serializa `ErrorDePortal` con el mismo cuerpo problem+json que
 * `ProblemDetailsFilter` (type, title, status, detail, instance de plantilla,
 * codigo, requestId). Solo captura ErrorDePortal; el resto de las excepciones
 * sigue llegando al filtro global.
 */
@Catch(ErrorDePortal)
export class ErroresPortalFilter implements ExceptionFilter {
  catch(exception: ErrorDePortal, host: ArgumentsHost): void {
    const res = host.switchToHttp().getResponse<RespuestaHttp>();
    const req = host.switchToHttp().getRequest<RequestHttp>();
    const entrada = ERRORES_PORTAL[exception.codigo];
    res
      .status(entrada.status)
      .contentType('application/problem+json')
      .json({
        type: `urn:problema:${exception.codigo.toLowerCase()}`,
        title: entrada.titulo,
        status: entrada.status,
        detail: exception.detalle ?? entrada.titulo,
        // Plantilla de la ruta, nunca la URL cruda: puede llevar tokens.
        instance: req.route?.path ? `${req.baseUrl ?? ''}${req.route.path}` : '(sin ruta)',
        codigo: exception.codigo,
        requestId: contextoRequest.obtener()?.requestId ?? '',
      });
  }
}
