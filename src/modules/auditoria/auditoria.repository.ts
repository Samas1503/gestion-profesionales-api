import { Injectable } from '@nestjs/common';
import { Trx } from '../../database/db-driver';

export type FilaAuditoria = {
  id: string;
  ocurrido_en: unknown;
  origen: string;
  accion: string;
  recurso_tipo: string;
  recurso_id: string | null;
  actor_user_id: string | null;
  actor_roles: string[];
  request_id: string | null;
  metodo: string | null;
  ruta: string | null;
  status: number | null;
  resultado: string | null;
  ip: string | null;
  user_agent: string | null;
  diff: Record<string, unknown> | null;
};

export type EntradaRegistrarAuditoria = {
  origen: 'solicitud' | 'dominio';
  accion: string;
  recursoTipo: string;
  recursoId?: string | null;
  requestId?: string | null;
  metodo?: string | null;
  ruta?: string | null;
  status?: number | null;
  resultado?: 'exito' | 'denegado' | 'fallido' | 'error' | null;
  ip?: string | null;
  userAgent?: string | null;
  detalle?: Record<string, unknown>;
  diff?: Record<string, unknown> | null;
  cadenaHash: boolean;
};

export type FiltrosListado = {
  desde?: string;
  hasta?: string;
  userId?: string;
  accion?: string;
  recursoTipo?: string;
  recursoId?: string;
  resultado?: string;
  ip?: string;
  cursor?: { k: string; id: string };
  limite: number;
};

@Injectable()
export class AuditoriaRepository {
  /**
   * Única vía de escritura: la función SECURITY DEFINER `registrar_auditoria`,
   * sin calificar (ADR 0020). En transacción de tenant el search_path resuelve
   * la función tenant-local; sin tenant resuelve `app.registrar_auditoria`
   * (plataforma) por el search_path `app,public`.
   */
  async registrar(trx: Trx, e: EntradaRegistrarAuditoria): Promise<string> {
    const filas = await trx.query<{ registrar_auditoria: string }>(
      'select registrar_auditoria($1::jsonb) as registrar_auditoria',
      [
        JSON.stringify({
          cadena_hash: e.cadenaHash ? 'true' : 'false',
          origen: e.origen,
          accion: e.accion,
          recurso_tipo: e.recursoTipo,
          recurso_id: e.recursoId ?? null,
          request_id: e.requestId ?? null,
          metodo: e.metodo ?? null,
          ruta: e.ruta ?? null,
          status: e.status ?? null,
          resultado: e.resultado ?? null,
          ip: e.ip ?? null,
          user_agent: e.userAgent ?? null,
          detalle: e.detalle ?? {},
          diff: e.diff ?? null,
        }),
      ],
    );
    return filas[0].registrar_auditoria;
  }

  async listar(trx: Trx, f: FiltrosListado): Promise<FilaAuditoria[]> {
    const condiciones: string[] = [];
    const params: unknown[] = [];
    const agregar = (condicion: string, valor: unknown) => {
      params.push(valor);
      condiciones.push(condicion.replace('$', `$${params.length}`));
    };
    if (f.desde) agregar('ocurrido_en >= $::timestamptz', f.desde);
    if (f.hasta) agregar('ocurrido_en <= $::timestamptz', f.hasta);
    if (f.userId) agregar('actor_user_id = $::uuid', f.userId);
    if (f.accion) agregar('accion = $', f.accion);
    if (f.recursoTipo) agregar('recurso_tipo = $', f.recursoTipo);
    if (f.recursoId) agregar('recurso_id = $::uuid', f.recursoId);
    if (f.resultado) agregar('resultado = $', f.resultado);
    if (f.ip) agregar('host(ip) = $', f.ip);
    if (f.cursor) {
      params.push(f.cursor.k, f.cursor.id);
      condiciones.push(
        `(ocurrido_en < $${params.length - 1}::timestamptz or (ocurrido_en = $${params.length - 1}::timestamptz and id < $${params.length}::uuid))`,
      );
    }
    params.push(f.limite + 1);
    const donde = condiciones.length ? `where ${condiciones.join(' and ')}` : '';
    return trx.query<FilaAuditoria>(
      `select id, ocurrido_en, origen, accion, recurso_tipo, recurso_id, actor_user_id,
              actor_roles, request_id, metodo, ruta, status, resultado, ip, user_agent, diff
         from auditoria
         ${donde}
         order by ocurrido_en desc, id desc
         limit $${params.length}`,
      params,
    );
  }
}
