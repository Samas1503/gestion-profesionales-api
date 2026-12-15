import { Injectable } from '@nestjs/common';
import { Trx } from '../../../database/db-driver';
import { traducirViolacion } from '../../../database/errores-base-de-datos';
import { ErrorDeDominio } from '../../../common/errors/error-de-dominio';
import {
  DocumentoEntity,
  EstadoDocumento,
  FaltanteProfesionalEntity,
  TipoFaltanteEntity,
} from '../entities/documento.entity';

type FilaDocumento = {
  id: string;
  profesional_id: string;
  tipo_documento_id: string;
  tipo_codigo: string;
  tipo_nombre: string;
  estado: EstadoDocumento;
  anio: number | null;
  archivo_id: string | null;
  motivo_revision: string | null;
  revisado_en: string | Date | null;
  presentado_en: string | Date | null;
  created_at: string | Date;
  updated_at: string | Date;
};

function iso(valor: string | Date | null): string | null {
  if (valor === null) return null;
  if (valor instanceof Date) return valor.toISOString();
  const convertida = new Date(valor);
  return Number.isNaN(convertida.getTime()) ? valor : convertida.toISOString();
}

function entidad(f: FilaDocumento): DocumentoEntity {
  return {
    id: f.id,
    profesionalId: f.profesional_id,
    tipoDocumento: { id: f.tipo_documento_id, codigo: f.tipo_codigo, nombre: f.tipo_nombre },
    estado: f.estado,
    anio: f.anio === null ? null : Number(f.anio),
    archivoId: f.archivo_id,
    motivoRevision: f.motivo_revision,
    revisadoEn: iso(f.revisado_en),
    presentadoEn: iso(f.presentado_en),
    creadoEn: iso(f.created_at) as string,
    actualizadoEn: iso(f.updated_at) as string,
  };
}

const MAPA_DOCUMENTO = {
  documentos_activo_unico: 'DOCUMENTO_DUPLICADO',
  documentos_presentado_unico: 'DOCUMENTO_DUPLICADO',
} as const;

/** PGlite entrega el error crudo dentro de la transacción; se reconocen ambas formas. */
function traducirViolacionDocumento(error: unknown): never {
  const crudo = error as { constraint?: unknown; code?: unknown };
  if (typeof crudo?.constraint === 'string' && crudo.constraint in MAPA_DOCUMENTO) {
    throw new ErrorDeDominio('DOCUMENTO_DUPLICADO');
  }
  if (crudo?.code === '23503') throw new ErrorDeDominio('REFERENCIA_INVALIDA');
  traducirViolacion(error, MAPA_DOCUMENTO);
}

const SELECT_DOCUMENTO = `
  select d.id, d.profesional_id, d.tipo_documento_id,
         t.codigo as tipo_codigo, t.nombre as tipo_nombre,
         d.estado, d.anio, d.archivo_id, d.motivo_revision, d.revisado_en,
         d.presentado_en, d.created_at, d.updated_at
  from documentos d
  join tipos_documento t
    on t.tenant_id = d.tenant_id and t.id = d.tipo_documento_id
`;

/**
 * RN-1.18: un obligatorio está sin aprobar si no existe ningún documento
 * aprobado de ese tipo para el legajo. No depende de filas ficticias ni de año.
 */
export const SQL_TIPO_FALTANTE = `
  not exists (
    select 1 from documentos d
    where d.tenant_id = p.tenant_id
      and d.profesional_id = p.id
      and d.tipo_documento_id = t.id
      and d.estado = 'aprobado'
      and d.eliminado_en is null
  )
`;

/** Situación operativa del obligatorio sin aprobar, con prioridad de la fila activa. */
export const SQL_SITUACION_TIPO = `
  case
    when exists (
      select 1 from documentos d
      where d.tenant_id = p.tenant_id and d.profesional_id = p.id
        and d.tipo_documento_id = t.id and d.estado = 'presentado' and d.eliminado_en is null
    ) then 'en_revision'
    when exists (
      select 1 from documentos d
      where d.tenant_id = p.tenant_id and d.profesional_id = p.id
        and d.tipo_documento_id = t.id and d.estado = 'observado' and d.eliminado_en is null
    ) then 'observado'
    when exists (
      select 1 from documentos d
      where d.tenant_id = p.tenant_id and d.profesional_id = p.id
        and d.tipo_documento_id = t.id and d.estado = 'rechazado' and d.eliminado_en is null
    ) then 'rechazado'
    else 'sin_presentar'
  end
`;

// Parámetros de los fragmentos de faltantes: $1 tenant, $2 estadoHabilitacion,
// $3 tipoDocumentoId filtro. $4 queda reservado por compatibilidad de llamadas viejas.
export const SQL_TIPOS_OBLIGATORIOS = `
  select t.id, t.codigo, t.nombre
  from tipos_documento t
  where t.tenant_id = $1
    and t.obligatorio = true
    and t.eliminado_en is null
    and ($3::uuid is null or t.id = $3)
`;

@Injectable()
export class DocumentosRepository {
  async listar(
    trx: Trx,
    tenantId: string,
    e: {
      profesionalId?: string;
      tipoDocumentoId?: string;
      estado?: EstadoDocumento;
      anio?: number;
      cursor: { k: string; id: string } | null;
      limite: number;
    },
  ): Promise<DocumentoEntity[]> {
    const filas = await trx.query<FilaDocumento>(
      `${SELECT_DOCUMENTO}
       where d.tenant_id = $1
         and d.eliminado_en is null
         and ($2::uuid is null or d.profesional_id = $2)
         and ($3::uuid is null or d.tipo_documento_id = $3)
         and ($4::text is null or d.estado = $4)
         and ($5::int is null or d.anio = $5)
         and (
           $6::timestamptz is null
           or d.created_at > $6
           or (d.created_at = $6 and d.id > $7::uuid)
         )
       order by d.created_at, d.id
       limit $8`,
      [
        tenantId,
        e.profesionalId ?? null,
        e.tipoDocumentoId ?? null,
        e.estado ?? null,
        e.anio ?? null,
        e.cursor?.k ?? null,
        e.cursor?.id ?? null,
        e.limite,
      ],
    );
    return filas.map(entidad);
  }

  async buscarPorId(trx: Trx, tenantId: string, id: string): Promise<DocumentoEntity | null> {
    const filas = await trx.query<FilaDocumento>(
      `${SELECT_DOCUMENTO}
       where d.tenant_id = $1 and d.id = $2 and d.eliminado_en is null`,
      [tenantId, id],
    );
    return filas[0] ? entidad(filas[0]) : null;
  }

  async existeProfesional(trx: Trx, tenantId: string, profesionalId: string): Promise<boolean> {
    const filas = await trx.query<{ id: string }>(
      `select id from profesionales
       where tenant_id = $1 and id = $2 and eliminado_en is null`,
      [tenantId, profesionalId],
    );
    return Boolean(filas[0]);
  }

  async existeTipo(trx: Trx, tenantId: string, tipoDocumentoId: string): Promise<boolean> {
    const filas = await trx.query<{ id: string }>(
      `select id from tipos_documento
       where tenant_id = $1 and id = $2 and eliminado_en is null`,
      [tenantId, tipoDocumentoId],
    );
    return Boolean(filas[0]);
  }

  /** Respaldo digital válido para el legajo: contexto correcto y entidad del mismo profesional. */
  async existeArchivoDeLegajo(
    trx: Trx,
    tenantId: string,
    profesionalId: string,
    archivoId: string,
  ): Promise<boolean> {
    const filas = await trx.query<{ id: string }>(
      `select id from archivos
       where tenant_id = $1 and id = $2
         and contexto = 'documentos/legajo'
         and entidad_id = $3`,
      [tenantId, archivoId, profesionalId],
    );
    return Boolean(filas[0]);
  }

  async insertar(
    trx: Trx,
    tenantId: string,
    e: {
      profesionalId: string;
      tipoDocumentoId: string;
      anio: number | null;
      presentadoEn: string | null;
      archivoId: string | null;
    },
  ): Promise<DocumentoEntity> {
    try {
      const filas = await trx.query<{ id: string }>(
        `insert into documentos (
           tenant_id, profesional_id, tipo_documento_id, estado, anio, presentado_en, archivo_id
         ) values ($1, $2, $3, 'presentado', $4, $5, $6)
         returning id`,
        [tenantId, e.profesionalId, e.tipoDocumentoId, e.anio, e.presentadoEn, e.archivoId],
      );
      const creado = await this.buscarPorId(trx, tenantId, filas[0].id);
      if (!creado) throw new Error('No se pudo leer el documento recién insertado');
      return creado;
    } catch (error) {
      traducirViolacionDocumento(error);
    }
  }

  async actualizar(
    trx: Trx,
    tenantId: string,
    id: string,
    cambios: {
      estado?: EstadoDocumento;
      anio?: number;
      presentadoEn?: string;
      archivoId?: string | null;
      motivoRevision?: string | null;
      revisadoEn?: string | null;
    },
  ): Promise<void> {
    const columnas = {
      estado: 'estado',
      anio: 'anio',
      presentadoEn: 'presentado_en',
      archivoId: 'archivo_id',
      motivoRevision: 'motivo_revision',
      revisadoEn: 'revisado_en',
    } as const;
    const partes: string[] = [];
    const params: unknown[] = [tenantId, id];
    for (const [campo, columna] of Object.entries(columnas)) {
      const valor = cambios[campo as keyof typeof columnas];
      if (valor === undefined) continue;
      params.push(valor);
      partes.push(`${columna} = $${params.length}`);
    }
    if (!partes.length) return;
    try {
      await trx.query(
        `update documentos
         set ${partes.join(', ')}
         where tenant_id = $1 and id = $2 and eliminado_en is null`,
        params,
      );
    } catch (error) {
      traducirViolacionDocumento(error);
    }
  }

  /** Invalida la formación validada cuyo respaldo dejó de estar aprobado. Devuelve los ids afectados. */
  async invalidarFormacionesPorRespaldo(
    trx: Trx,
    tenantId: string,
    documentoId: string,
  ): Promise<string[]> {
    const filas = await trx.query<{ id: string }>(
      `update formaciones
       set estado_validacion = 'pendiente', validada_en = null
       where tenant_id = $1 and documento_id = $2
         and estado_validacion = 'validada'
         and eliminado_en is null
       returning id`,
      [tenantId, documentoId],
    );
    return filas.map((f) => f.id);
  }

  /** Profesionales con al menos un tipo obligatorio sin aprobar (RN-1.18). */
  async profesionalesConFaltantes(
    trx: Trx,
    tenantId: string,
    e: {
      estadoHabilitacion?: string;
      tipoDocumentoId?: string;
      anio?: number;
      cursor: { k: string; id: string } | null;
      limite: number;
    },
  ): Promise<{ id: string; nombreCompleto: string; matricula: string }[]> {
    const filas = await trx.query<{
      id: string;
      nombre_completo: string;
      matricula: string;
    }>(
      `select p.id, p.nombre_completo, p.matricula
       from profesionales p
       where p.tenant_id = $1
         and p.eliminado_en is null
         and ($2::text is null or p.estado_habilitacion = $2)
         and exists (
           select 1
           from (${SQL_TIPOS_OBLIGATORIOS}) t
           where ${SQL_TIPO_FALTANTE}
         )
         and (
           $5::text is null
           or p.nombre_completo > $5
           or (p.nombre_completo = $5 and p.id > $6::uuid)
         )
       order by p.nombre_completo, p.id
       limit $7`,
      [
        tenantId,
        e.estadoHabilitacion ?? null,
        e.tipoDocumentoId ?? null,
        null,
        e.cursor?.k ?? null,
        e.cursor?.id ?? null,
        e.limite,
      ],
    );
    return filas.map((f) => ({
      id: f.id,
      nombreCompleto: f.nombre_completo,
      matricula: f.matricula,
    }));
  }

  /** Tipos obligatorios sin aprobar de un legajo puntual, con su situación operativa. */
  async tiposFaltantesDeProfesional(
    trx: Trx,
    tenantId: string,
    profesionalId: string,
    e: { tipoDocumentoId?: string; anio?: number },
  ): Promise<TipoFaltanteEntity[]> {
    return trx.query<TipoFaltanteEntity>(
      `select t.id, t.codigo, t.nombre, ${SQL_SITUACION_TIPO} as situacion
       from profesionales p
       cross join (${SQL_TIPOS_OBLIGATORIOS}) t
       where p.tenant_id = $1
         and p.id = $5
         and p.eliminado_en is null
         and ${SQL_TIPO_FALTANTE}
       order by t.codigo`,
      [tenantId, null, e.tipoDocumentoId ?? null, null, profesionalId],
    );
  }

  async agruparFaltantes(
    trx: Trx,
    tenantId: string,
    profesionales: { id: string; nombreCompleto: string; matricula: string }[],
    e: { tipoDocumentoId?: string; anio?: number },
  ): Promise<FaltanteProfesionalEntity[]> {
    const salida: FaltanteProfesionalEntity[] = [];
    for (const profesional of profesionales) {
      const tiposFaltantes = await this.tiposFaltantesDeProfesional(
        trx,
        tenantId,
        profesional.id,
        e,
      );
      if (tiposFaltantes.length) salida.push({ profesional, tiposFaltantes });
    }
    return salida;
  }
}
