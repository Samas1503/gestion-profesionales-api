import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { createHash } from 'node:crypto';
import { concatMap, from, of } from 'rxjs';
import { CLAVE_IDEMPOTENTE } from '../decorators/idempotente.decorator';
import { ErrorDeDominio } from '../errors/error-de-dominio';
import { TransactionRunner } from '../../database/transaction-runner';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HORAS_VIGENCIA = 24;

type RequestHttp = {
  method: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
  baseUrl?: string;
  route?: { path?: string | string[] };
};
type ResponseHttp = { status: (n: number) => void };

type FilaIdempotencia = {
  ruta: string;
  hash_cuerpo: string;
  status: number;
  respuesta: unknown;
  expira_en: string | Date;
};

function hashCuerpo(cuerpo: unknown): string {
  return createHash('sha256')
    .update(JSON.stringify(cuerpo ?? {}))
    .digest('hex');
}

function rutaPlantilla(req: RequestHttp): string {
  const path = req.route?.path;
  const plantilla = Array.isArray(path) ? path.join('|') : path;
  const base = req.baseUrl && req.baseUrl !== '/' ? req.baseUrl : '';
  return `${base}${plantilla ?? ''}`;
}

/**
 * RN-0.26: idempotencia con Idempotency-Key UUID sobre la tabla `idempotencia`
 * del schema tenant (ADR 0020): la transacción fija el search_path por tenantId.
 * Misma clave + ruta + hash devuelve la respuesta guardada; cuerpo distinto da 409;
 * si el endpoint la exige (@Idempotente({ requerida: true })) y falta, 428.
 * Las respuestas vencen a las 24 horas y se recalculan.
 */
@Injectable()
export class IdempotenciaInterceptor implements NestInterceptor {
  constructor(
    private readonly reflector: Reflector,
    private readonly runner: TransactionRunner,
  ) {}

  async intercept(context: ExecutionContext, next: CallHandler) {
    const opciones = this.reflector.getAllAndOverride<{ requerida: boolean } | undefined>(
      CLAVE_IDEMPOTENTE,
      [context.getHandler(), context.getClass()],
    );
    if (!opciones) return next.handle();

    const req = context.switchToHttp().getRequest<RequestHttp>();
    const res = context.switchToHttp().getResponse<ResponseHttp>();
    const cruda = req.headers['idempotency-key'];
    const clave = Array.isArray(cruda) ? cruda[0] : cruda;
    if (typeof clave !== 'string' || !UUID.test(clave)) {
      if (opciones.requerida) throw new ErrorDeDominio('IDEMPOTENCIA_REQUERIDA');
      return next.handle();
    }

    const ruta = rutaPlantilla(req);
    const hash = hashCuerpo(req.body);
    const claveNorm = clave.toLowerCase();

    const previa = await this.runner.runEnTenant(async (trx) => {
      const filas = await trx.query<FilaIdempotencia>(
        'select ruta, hash_cuerpo, status, respuesta, expira_en from idempotencia where clave = $1',
        [claveNorm],
      );
      return filas[0];
    });

    if (previa && new Date(previa.expira_en).getTime() > Date.now()) {
      if (previa.ruta !== ruta || previa.hash_cuerpo !== hash) {
        throw new ErrorDeDominio('IDEMPOTENCIA_CONFLICTO');
      }
      res.status(Number(previa.status));
      return of(previa.respuesta);
    }

    return next.handle().pipe(
      concatMap((resultado) =>
        from(
          this.runner.runEnTenant(async (trx) => {
            // Si había una fila vencida se descarta y se recalcula.
            await trx.query('delete from idempotencia where clave = $1', [claveNorm]);
            await trx.query(
              `insert into idempotencia(tenant_id, clave, ruta, hash_cuerpo, status, respuesta, expira_en)
               values ((select app.current_tenant_id()), $1, $2, $3, $4, $5::jsonb, now() + interval '${HORAS_VIGENCIA} hours')`,
              [
                claveNorm,
                ruta,
                hash,
                (res as { statusCode?: number }).statusCode ?? 200,
                JSON.stringify(resultado ?? null),
              ],
            );
          }),
        ).pipe(concatMap(() => of(resultado))),
      ),
    );
  }
}
