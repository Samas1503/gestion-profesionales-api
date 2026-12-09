import { Injectable } from '@nestjs/common';
import { Trx } from '../../../database/db-driver';
import { CredencialConLegajo } from '../entities/credencial.entity';

type FilaCredencial = {
  id: string;
  profesional_id: string;
  token_verificacion: string;
  emitida_en: string | Date;
  nombre_completo: string;
  matricula: string;
  foto_url: string | null;
};

function mapearFila(fila: FilaCredencial): CredencialConLegajo {
  return {
    id: fila.id,
    profesionalId: fila.profesional_id,
    nombreCompleto: fila.nombre_completo,
    matricula: fila.matricula,
    fotoUrl: fila.foto_url,
    tokenVerificacion: fila.token_verificacion,
    emitidaEn: new Date(fila.emitida_en),
  };
}

/**
 * SQL plano sobre Trx (D2). Las consultas de negocio corren con el tenant
 * del contexto y RLS; los datos del legajo salen del JOIN con profesionales,
 * sin importar repositories de otros módulos.
 */
@Injectable()
export class CredencialesRepository {
  /** Credencial vigente (no revocada) del profesional, con los datos del legajo. */
  async buscarVigenteConLegajo(
    trx: Trx,
    profesionalId: string,
  ): Promise<CredencialConLegajo | null> {
    const filas = await trx.query<FilaCredencial>(
      `select c.id, c.profesional_id, c.token_verificacion, c.emitida_en,
              p.nombre_completo, p.matricula, p.foto_url
       from public.credenciales c
       join public.profesionales p
         on p.tenant_id = c.tenant_id and p.id = c.profesional_id
       where c.profesional_id = $1 and c.revocada_en is null`,
      [profesionalId],
    );
    return filas[0] ? mapearFila(filas[0]) : null;
  }

  async existeProfesional(trx: Trx, profesionalId: string): Promise<boolean> {
    const filas = await trx.query<{ id: string }>(
      'select id from public.profesionales where id = $1',
      [profesionalId],
    );
    return filas.length > 0;
  }

  /** Configuración del tenant del contexto (RLS limita al tenant actual). */
  async configuracionTenant(trx: Trx, tenantId: string): Promise<Record<string, unknown>> {
    const filas = await trx.query<{ configuracion: Record<string, unknown> }>(
      'select configuracion from public.tenants where id = $1',
      [tenantId],
    );
    return filas[0]?.configuracion ?? {};
  }

  /** Revoca la credencial vigente del profesional; devuelve su id si existía. */
  async revocarVigente(trx: Trx, profesionalId: string): Promise<string | null> {
    const filas = await trx.query<{ id: string }>(
      `update public.credenciales
       set revocada_en = now()
       where profesional_id = $1 and revocada_en is null
       returning id`,
      [profesionalId],
    );
    return filas[0]?.id ?? null;
  }

  /** Inserta la credencial nueva con el token opaco ya generado por el service. */
  async insertar(
    trx: Trx,
    e: { profesionalId: string; token: string },
  ): Promise<CredencialConLegajo> {
    const filas = await trx.query<FilaCredencial>(
      `insert into public.credenciales(tenant_id, profesional_id, token_verificacion)
       values ((select app.current_tenant_id())::uuid, $1, $2)
       returning id, profesional_id, token_verificacion, emitida_en`,
      [e.profesionalId, e.token],
    );
    const base = filas[0];
    const conLegajo = await trx.query<FilaCredencial>(
      `select c.id, c.profesional_id, c.token_verificacion, c.emitida_en,
              p.nombre_completo, p.matricula, p.foto_url
       from public.credenciales c
       join public.profesionales p
         on p.tenant_id = c.tenant_id and p.id = c.profesional_id
       where c.id = $1`,
      [base.id],
    );
    return mapearFila(conLegajo[0]);
  }
}
