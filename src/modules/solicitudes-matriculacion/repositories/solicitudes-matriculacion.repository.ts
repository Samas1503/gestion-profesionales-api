import { Injectable } from '@nestjs/common';
import { Trx } from '../../../database/db-driver';
import {
  EstadoSolicitudMatriculacion,
  SolicitudMatriculacionEntity,
} from '../entities/solicitud-matriculacion.entity';

type FilaDocumento = { tipo: string; detalle: string | null };

type FilaSolicitud = {
  id: string;
  nombre_completo: string;
  email: string;
  telefono: string;
  estado: EstadoSolicitudMatriculacion;
  motivo_resolucion: string | null;
  profesional_id: string | null;
  created_at: unknown;
  resuelta_en: unknown;
  documentos?: FilaDocumento[] | null;
};

function fechaHora(valor: unknown): string | null {
  if (valor === null || valor === undefined) return null;
  if (valor instanceof Date) return valor.toISOString();
  const fecha = new Date(String(valor));
  return Number.isNaN(fecha.getTime()) ? String(valor) : fecha.toISOString();
}

function entidad(f: FilaSolicitud): SolicitudMatriculacionEntity {
  return {
    id: f.id,
    nombreCompleto: f.nombre_completo,
    email: f.email,
    telefono: f.telefono,
    estado: f.estado,
    documentos: (f.documentos ?? []).map((d) => ({ tipo: d.tipo, detalle: d.detalle })),
    motivoResolucion: f.motivo_resolucion,
    profesionalId: f.profesional_id,
    creadoEn: fechaHora(f.created_at) ?? '',
    resueltaEn: fechaHora(f.resuelta_en),
  };
}

const SELECT_CON_DOCUMENTOS = `
  select s.id, s.nombre_completo, s.email, s.telefono, s.estado, s.motivo_resolucion,
         s.profesional_id, s.created_at, s.resuelta_en,
         coalesce(
           jsonb_agg(jsonb_build_object('tipo', d.tipo, 'detalle', d.detalle)
                     order by d.created_at, d.id)
           filter (where d.id is not null),
           '[]'::jsonb
         ) as documentos
  from solicitudes_matriculacion s
  left join solicitud_matriculacion_documentos d
    on d.tenant_id = s.tenant_id and d.solicitud_id = s.id and d.eliminado_en is null
`;

@Injectable()
export class SolicitudesMatriculacionRepository {
  async registrarPublica(
    trx: Trx,
    tenantId: string,
    e: {
      nombreCompleto: string;
      email: string;
      telefono: string;
      documentos: { tipo: string; detalle?: string }[];
    },
  ): Promise<void> {
    await trx.query('select registrar_solicitud_matriculacion($1,$2,$3,$4,$5::jsonb)', [
      tenantId,
      e.nombreCompleto,
      e.email,
      e.telefono,
      JSON.stringify(e.documentos),
    ]);
  }

  async listar(
    trx: Trx,
    tenantId: string,
    e: {
      estado?: EstadoSolicitudMatriculacion;
      cursor: { k: string; id: string } | null;
      limite: number;
    },
  ): Promise<SolicitudMatriculacionEntity[]> {
    const filas = await trx.query<FilaSolicitud>(
      `${SELECT_CON_DOCUMENTOS}
       where s.tenant_id = $1
         and s.eliminado_en is null
         and ($2::text is null or s.estado = $2)
         and (
           $3::timestamptz is null
           or (s.created_at, s.id) < ($3::timestamptz, $4::uuid)
         )
       group by s.id
       order by s.created_at desc, s.id desc
       limit $5`,
      [tenantId, e.estado ?? null, e.cursor?.k ?? null, e.cursor?.id ?? null, e.limite],
    );
    return filas.map(entidad);
  }

  async buscarPorId(
    trx: Trx,
    tenantId: string,
    id: string,
  ): Promise<SolicitudMatriculacionEntity | null> {
    const filas = await trx.query<FilaSolicitud>(
      `${SELECT_CON_DOCUMENTOS}
       where s.tenant_id = $1 and s.id = $2 and s.eliminado_en is null
       group by s.id`,
      [tenantId, id],
    );
    return filas[0] ? entidad(filas[0]) : null;
  }

  async buscarParaActualizar(
    trx: Trx,
    tenantId: string,
    id: string,
  ): Promise<SolicitudMatriculacionEntity | null> {
    const filas = await trx.query<FilaSolicitud>(
      `select id, nombre_completo, email, telefono, estado, motivo_resolucion,
              profesional_id, created_at, resuelta_en, '[]'::jsonb as documentos
       from solicitudes_matriculacion
       where tenant_id = $1 and id = $2 and eliminado_en is null
       for update`,
      [tenantId, id],
    );
    return filas[0] ? entidad(filas[0]) : null;
  }

  async marcarResolucion(
    trx: Trx,
    tenantId: string,
    id: string,
    e: {
      estado: EstadoSolicitudMatriculacion;
      motivo: string | null;
      profesionalId: string | null;
      resueltaPor: string;
    },
  ): Promise<void> {
    await trx.query(
      `update solicitudes_matriculacion
       set estado = $3,
           motivo_resolucion = $4,
           profesional_id = $5,
           resuelta_por = $6,
           resuelta_en = now()
       where tenant_id = $1 and id = $2`,
      [tenantId, id, e.estado, e.motivo, e.profesionalId, e.resueltaPor],
    );
  }
}
