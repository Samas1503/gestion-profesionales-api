import { Injectable } from '@nestjs/common';
import { Trx } from '../../../database/db-driver';

export type ResultadoVinculacionGoogle = {
  resultado: 'vinculada' | 'ya_vinculada' | 'sin_coincidencia';
  profesionalId: string | null;
  motivo: string | null;
};

@Injectable()
export class VinculacionGoogleRepository {
  async tenantIdPorSlug(trx: Trx, slug: string): Promise<string | null> {
    const filas = await trx.query<{ tenant_id_por_slug: string | null }>(
      'select app.tenant_id_por_slug($1)',
      [slug],
    );
    return filas[0]?.tenant_id_por_slug ?? null;
  }

  async completar(
    trx: Trx,
    e: { tenantId: string; userId: string; email: string; authProveedor: string },
  ): Promise<ResultadoVinculacionGoogle> {
    const filas = await trx.query<{
      resultado: 'vinculada' | 'ya_vinculada' | 'sin_coincidencia';
      profesional_id: string | null;
      motivo: string | null;
    }>('select * from completar_vinculacion_google($1,$2,$3,$4)', [
      e.tenantId,
      e.userId,
      e.email,
      e.authProveedor,
    ]);
    const fila = filas[0];
    return {
      resultado: fila?.resultado ?? 'sin_coincidencia',
      profesionalId: fila?.profesional_id ?? null,
      motivo: fila?.motivo ?? 'sin_precarga_unica',
    };
  }
}
