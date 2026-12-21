import { Injectable } from '@nestjs/common';
import { Trx } from '../../../database/db-driver';
import {
  ActividadPanelEntity,
  ProfesionalDocumentacionPendienteEntity,
  SituacionDocumentoPendiente,
  TipoActividadPanel,
} from '../entities/panel.entity';

type FilaActividad = {
  tipo: TipoActividadPanel;
  ocurrido_en: Date | string;
  profesional_id: string | null;
  nombre_completo: string | null;
  matricula: string | null;
};

function fechaHora(valor: Date | string): string {
  if (valor instanceof Date) return valor.toISOString();
  const fecha = new Date(String(valor));
  return Number.isNaN(fecha.getTime()) ? String(valor) : fecha.toISOString();
}

@Injectable()
export class PanelRepository {
  async conteosMatriculados(
    trx: Trx,
    tenantId: string,
  ): Promise<{
    registrados: number;
    habilitados: number;
    noHabilitados: number;
    pendientes: number;
  }> {
    const filas = await trx.query<{
      registrados: string | number;
      habilitados: string | number;
      no_habilitados: string | number;
      pendientes: string | number;
    }>(
      `select count(*) as registrados,
              count(*) filter (where estado_habilitacion = 'habilitado') as habilitados,
              count(*) filter (where estado_habilitacion = 'no_habilitado') as no_habilitados,
              count(*) filter (where estado_habilitacion = 'pendiente') as pendientes
       from profesionales
       where tenant_id = $1 and eliminado_en is null`,
      [tenantId],
    );
    const f = filas[0];
    return {
      registrados: Number(f?.registrados ?? 0),
      habilitados: Number(f?.habilitados ?? 0),
      noHabilitados: Number(f?.no_habilitados ?? 0),
      pendientes: Number(f?.pendientes ?? 0),
    };
  }

  async conteosDocumentacion(
    trx: Trx,
    tenantId: string,
  ): Promise<{ incompletos: number; presentacionesEnRevision: number }> {
    const filas = await trx.query<{
      incompletos: string | number;
      presentaciones_en_revision: string | number;
    }>(
      `with obligatorios as (
         select t.id
         from tipos_documento t
         where t.tenant_id = $1 and t.obligatorio and t.eliminado_en is null
       ), incompletos as (
         select p.id
         from profesionales p
         where p.tenant_id = $1 and p.eliminado_en is null
           and exists (
             select 1
             from obligatorios o
             where not exists (
               select 1
               from documentos d
               where d.tenant_id = p.tenant_id
                 and d.profesional_id = p.id
                 and d.tipo_documento_id = o.id
                 and d.estado = 'aprobado'
                 and d.eliminado_en is null
             )
           )
       )
       select (select count(*) from incompletos) as incompletos,
              (
                select count(*)
                from documentos d
                where d.tenant_id = $1
                  and d.estado = 'presentado'
                  and d.eliminado_en is null
              ) as presentaciones_en_revision`,
      [tenantId],
    );
    return {
      incompletos: Number(filas[0]?.incompletos ?? 0),
      presentacionesEnRevision: Number(filas[0]?.presentaciones_en_revision ?? 0),
    };
  }

  async actividadReciente(trx: Trx, tenantId: string): Promise<ActividadPanelEntity[]> {
    const filas = await trx.query<FilaActividad>('select * from actividad_panel($1)', [tenantId]);
    return filas.map((f) => ({
      tipo: f.tipo,
      ocurridoEn: fechaHora(f.ocurrido_en),
      profesional:
        f.profesional_id && f.nombre_completo && f.matricula
          ? { id: f.profesional_id, nombreCompleto: f.nombre_completo, matricula: f.matricula }
          : null,
    }));
  }

  /**
   * Filas (profesional × tipo obligatorio sin aprobar). La situación sale de la
   * fila activa si existe; un rechazo histórico solo se muestra cuando no hay
   * presentación nueva en revisión u observación.
   */
  async pendientesPorProfesional(
    trx: Trx,
    tenantId: string,
    estadoHabilitacion?: 'habilitado' | 'no_habilitado' | 'pendiente',
  ): Promise<ProfesionalDocumentacionPendienteEntity[]> {
    const filas = await trx.query<{
      profesional_id: string;
      nombre_completo: string;
      matricula: string;
      estado_habilitacion: 'habilitado' | 'no_habilitado' | 'pendiente';
      tipo_id: string;
      codigo: string;
      tipo_nombre: string;
      situacion: SituacionDocumentoPendiente;
    }>(
      `with pendientes as (
         select p.id as profesional_id, p.nombre_completo, p.matricula, p.estado_habilitacion,
                t.id as tipo_id, t.codigo, t.nombre as tipo_nombre,
                case
                  when activo.estado = 'presentado' then 'en_revision'::text
                  when activo.estado = 'observado' then 'observado'::text
                  when activo.estado is not null then 'sin_presentar'::text
                  when existe_rechazado.profesional_id is not null then 'rechazado'::text
                  else 'sin_presentar'::text
                end as situacion
         from profesionales p
         cross join tipos_documento t
         left join lateral (
           select d.estado
           from documentos d
           where d.tenant_id = p.tenant_id
             and d.profesional_id = p.id
             and d.tipo_documento_id = t.id
             and d.estado in ('presentado', 'observado')
             and d.eliminado_en is null
           order by case d.estado when 'presentado' then 0 else 1 end, d.created_at desc
           limit 1
         ) activo on true
         left join lateral (
           select d.profesional_id
           from documentos d
           where d.tenant_id = p.tenant_id
             and d.profesional_id = p.id
             and d.tipo_documento_id = t.id
             and d.estado = 'rechazado'
             and d.eliminado_en is null
           limit 1
         ) existe_rechazado on true
         where p.tenant_id = $1
           and p.eliminado_en is null
           and t.tenant_id = p.tenant_id
           and t.obligatorio
           and t.eliminado_en is null
           and ($2::text is null or p.estado_habilitacion = $2)
           and not exists (
             select 1
             from documentos aprobado
             where aprobado.tenant_id = p.tenant_id
               and aprobado.profesional_id = p.id
               and aprobado.tipo_documento_id = t.id
               and aprobado.estado = 'aprobado'
               and aprobado.eliminado_en is null
           )
       )
       select * from pendientes
       order by lower(nombre_completo), profesional_id, codigo`,
      [tenantId, estadoHabilitacion ?? null],
    );

    const porProfesional = new Map<string, ProfesionalDocumentacionPendienteEntity>();
    for (const f of filas) {
      let item = porProfesional.get(f.profesional_id);
      if (!item) {
        item = {
          profesional: {
            id: f.profesional_id,
            nombreCompleto: f.nombre_completo,
            matricula: f.matricula,
            estadoHabilitacion: f.estado_habilitacion,
          },
          sinPresentar: 0,
          enRevision: 0,
          observados: 0,
          rechazados: 0,
          tiposPendientes: [],
        };
        porProfesional.set(f.profesional_id, item);
      }
      if (f.situacion === 'sin_presentar') item.sinPresentar += 1;
      if (f.situacion === 'en_revision') item.enRevision += 1;
      if (f.situacion === 'observado') item.observados += 1;
      if (f.situacion === 'rechazado') item.rechazados += 1;
      item.tiposPendientes.push({
        id: f.tipo_id,
        codigo: f.codigo,
        nombre: f.tipo_nombre,
        situacion: f.situacion,
      });
    }
    return [...porProfesional.values()].sort((a, b) => {
      const cantidadA = a.tiposPendientes.length;
      const cantidadB = b.tiposPendientes.length;
      if (cantidadA !== cantidadB) return cantidadB - cantidadA;
      const nombre = a.profesional.nombreCompleto.localeCompare(
        b.profesional.nombreCompleto,
        'es',
        { sensitivity: 'base' },
      );
      return nombre !== 0 ? nombre : a.profesional.id.localeCompare(b.profesional.id);
    });
  }
}
