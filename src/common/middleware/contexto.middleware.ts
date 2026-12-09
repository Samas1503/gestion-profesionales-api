import { Injectable, NestMiddleware } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { contextoRequest } from '../contexto/contexto-request';
const UUIDV4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
type RequestHttp = { headers: Record<string, string | string[] | undefined> };
type ResponseHttp = { setHeader: (n: string, v: string) => void };
type NextFunction = () => void;
@Injectable()
export class ContextoMiddleware implements NestMiddleware {
  use(req: RequestHttp, res: ResponseHttp, next: NextFunction) {
    const h = req.headers['x-request-id'];
    const requestId = typeof h === 'string' && UUIDV4.test(h) ? h : randomUUID();
    res.setHeader('X-Request-Id', requestId);
    contextoRequest.run({ requestId }, () => next());
  }
}
