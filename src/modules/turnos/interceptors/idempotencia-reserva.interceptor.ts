import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { concatMap, from, of } from 'rxjs';
import { ErrorDeDominio } from '../../../common/errors/error-de-dominio';
import { TransactionRunner } from '../../../database/transaction-runner';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HORAS_VIGENCIA = 24;

type RequestHttp = {
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
  params?: Record<string, string>;
  baseUrl?: string;
  route?: { path?: string | string[] };
};
type ResponseHttp = { status: (n: number) => void; statusCode?: number };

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
 * RN-0.26 sobre la reserva pública: igual semántica que
 * IdempotenciaInterceptor, pero el tenant se resuelve del :tenantSlug de la
 * ruta porque las rutas @Publico no tienen sesión (la implementación global
 * exige sesión y no aplica acá).
 */
@Injectable()
export class IdempotenciaReservaInterceptor implements NestInterceptor {
  constructor(private readonly runner: TransactionRunner) {}

  async intercept(context: ExecutionContext, next: CallHandler) {
    const req = context.switchToHttp().getRequest<RequestHttp>();
    const res = context.switchToHttp().getResponse<ResponseHttp>();
    const cruda = req.headers['idempotency-key'];
    const clave = Array.isArray(cruda) ? cruda[0] : cruda;
    // La ficha exige la clave: falta o inválida → 428.
    if (typeof clave !== 'string' || !UUID.test(clave))
      throw new ErrorDeDominio('IDEMPOTENCIA_REQUERIDA');
    const slug = req.params?.tenantSlug;
    const tenantId = await this.runner.runSinTenant(async (trx) => {
      const filas = await trx.query<{ tenant_id_por_slug: string | null }>(
        'select app.tenant_id_por_slug($1) as tenant_id_por_slug',
        [slug ?? ''],
      );
      return filas[0]?.tenant_id_por_slug ?? null;
    });
    if (!tenantId) throw new ErrorDeDominio('NO_ENCONTRADO');

    const ruta = rutaPlantilla(req);
    const hash = hashCuerpo(req.body);
    const claveNorm = clave.toLowerCase();

    const previa = await this.runner.runEnTenantId(tenantId, async (trx) => {
      const filas = await trx.query<FilaIdempotencia>(
        'select ruta, hash_cuerpo, status, respuesta, expira_en from idempotencia where clave = $1',
        [claveNorm],
      );
      return filas[0];
    });

    if (previa && new Date(previa.expira_en).getTime() > Date.now()) {
      if (previa.ruta !== ruta || previa.hash_cuerpo !== hash)
        throw new ErrorDeDominio('IDEMPOTENCIA_CONFLICTO');
      res.status(Number(previa.status));
      return of(previa.respuesta);
    }

    return next
      .handle()
      .pipe(
        concatMap((resultado) =>
          from(
            this.guardar(tenantId, claveNorm, ruta, hash, res.statusCode ?? 200, resultado),
          ).pipe(concatMap(() => of(resultado))),
        ),
      );
  }

  private async guardar(
    tenantId: string,
    clave: string,
    ruta: string,
    hash: string,
    status: number,
    respuesta: unknown,
  ): Promise<void> {
    try {
      await this.runner.runEnTenantId(tenantId, async (trx) => {
        await trx.query('delete from idempotencia where clave = $1', [clave]);
        await trx.query(
          `insert into idempotencia(tenant_id, clave, ruta, hash_cuerpo, status, respuesta, expira_en)
           values ((select app.current_tenant_id()), $1, $2, $3, $4, $5::jsonb, now() + interval '${HORAS_VIGENCIA} hours')`,
          [clave, ruta, hash, status, JSON.stringify(respuesta ?? null)],
        );
      });
    } catch (error) {
      // Carrera con la misma clave: la PK (tenant_id, clave) decide el ganador.
      const pg = error as { codigo?: string; code?: string };
      if ((pg?.codigo ?? pg?.code) === '23505') throw new ErrorDeDominio('IDEMPOTENCIA_CONFLICTO');
      throw error;
    }
  }
}
