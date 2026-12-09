import { Injectable } from '@nestjs/common';
import { Trx } from '../../database/db-driver';
import { contextoRequest } from '../../common/contexto/contexto-request';
import { AuditoriaRepository } from './auditoria.repository';
@Injectable()
export class AuditoriaService {
  constructor(private readonly repo: AuditoriaRepository) {}
  async registrar(
    trx: Trx,
    e: {
      accion: string;
      recursoTipo: string;
      recursoId: string | null;
      detalle?: Record<string, unknown>;
    },
  ) {
    const ctx = contextoRequest.obtener();
    const s = ctx?.sesion;
    await this.repo.insertar(trx, {
      actorUserId: s?.userId ?? null,
      actorRoles: s?.roles ?? ['sistema'],
      accion: e.accion,
      recursoTipo: e.recursoTipo,
      recursoId: e.recursoId,
      requestId: ctx?.requestId ?? null,
      detalle: e.detalle ?? {},
    });
  }
}
