import { Injectable } from '@nestjs/common';
import { Trx } from '../../database/db-driver';

function arregloTexto(valores: readonly string[]): string {
  return `{${valores.map((x) => `"${x.replaceAll('\\', '\\\\').replaceAll('"', '\\"')}"`).join(',')}}`;
}

@Injectable()
export class AuditoriaRepository {
  async insertar(
    trx: Trx,
    e: {
      actorUserId: string | null;
      actorRoles: readonly string[];
      accion: string;
      recursoTipo: string;
      recursoId: string | null;
      requestId: string | null;
      detalle: Record<string, unknown>;
    },
  ): Promise<void> {
    await trx.query(
      `insert into public.auditoria(
        tenant_id, actor_user_id, actor_roles, accion, recurso_tipo, recurso_id, request_id, detalle
      ) values((select app.current_tenant_id()),$1,$2::text[],$3,$4,$5,$6,$7)`,
      [
        e.actorUserId,
        arregloTexto(e.actorRoles),
        e.accion,
        e.recursoTipo,
        e.recursoId,
        e.requestId,
        JSON.stringify(e.detalle),
      ],
    );
  }
}
