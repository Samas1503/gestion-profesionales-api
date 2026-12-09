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
  presentado_en: string | Date | null;
  created_at: string | Date;
  updated_at: string | Date;
};

function iso(valor: string | Date | null): string | null {
  if (valor === null) return null;
  if (valor instanceof Date) return valor.toISOString();
  const convertida = new Date(valor);
  // Si PGlite entrega texto no parseable, se devuelve como vino.
  return Number.isNaN(convertida.getTime()) ? valor : convertida.toISOString();
}

function entidad(f: FilaDocumento): DocumentoEntity {
  return {
    id: f.id,
    profesionalId: f.profesional_id,
    tipoDocumento: { id: f.tipo_documento_id, codigo: f.tipo_codigo, nombre: f.tipo_nombre },
    estado: f.estado,
    anio: f.anio === null ? null : Number(f.anio),
    presentadoEn: iso(f.presentado_en),
    creadoEn: iso(f.created_at) as string,
    actualizadoEn: iso(f.updated_at) as string,
  };
}

const MAPA_DOCUMENTO = {
  documentos_presentado_unico: 'DOCUMENTO_DUPLICADO',
} as const;

/** PGlite entrega el error crudo dentro de la transacción; se reconocen ambas formas. */
function traducirViolacionDocumento(error: unknown): never {
  const crudo = error as { constraint?: unknown; code?: unknown };
  if (typeof crudo?.constraint === 'string' && crudo.constraint in MAPA_DOCUMENTO) {
    throw new ErrorDeDominio('DOCUMENTO_DUPLICADO');
  }
  // FK compuesta: el profesional o el tipo no existen en el tenant (23503).
  if (crudo?.code === '23503') throw new ErrorDeDominio('REFERENCIA_INVALIDA');
  traducirViolacion(error, MAPA_DOCUMENTO);
}

const SELECT_DOCUMENTO = `
  select d.id, d.profesional_id, d.tipo_documento_id,
         t.codigo as tipo_codigo, t.nombre as tipo_nombre,
         d.estado, d.anio, d.presentado_en, d.created_at, d.updated_at
  from public.documentos d
  join public.tipos_documento t
    on t.tenant_id = d.tenant_id and t.id = d.tipo_documento_id
`;

/**
 * RN-1.4 exacta, en SQL: el tipo obligatorio es faltante para el legajo si
 * no tiene presentado (del año pedido, o de cualquier año sin filtro), o si
 * hay una fila `faltante` explícita (del año, si se filtra) sin presentado
 * que la cubra. Un faltante sin año lo cubre cualquier presentado del tipo;
 * uno con año, solo un presentado del mismo año.
 */
const SQL_TIPO_FALTANTE = `
  (
    not exists (
      select 1 from public.documentos d
      where d.tenant_id = p.tenant_id
        and d.profesional_id = p.id
        and d.tipo_documento_id = t.id
        and d.estado = 'presentado'
        and d.eliminado_en is null
        and ($4::int is null or d.anio = $4)
    )
    or exists (
      select 1 from public.documentos f
      where f.tenant_id = p.tenant_id
        and f.profesional_id = p.id
        and f.tipo_documento_id = t.id
        and f.estado = 'faltante'
        and f.eliminado_en is null
        and ($4::int is null or f.anio = $4)
        and not exists (
          select 1 from public.documentos pr
          where pr.tenant_id = p.tenant_id
            and pr.profesional_id = p.id
            and pr.tipo_documento_id = t.id
            and pr.estado = 'presentado'
            and pr.eliminado_en is null
            and (f.anio is null or pr.anio = f.anio)
        )
    )
  )
`;

// Parámetros de los fragmentos de faltantes: $1 tenant, $2 estadoHabilitacion,
// $3 tipoDocumentoId filtro, $4 anio filtro.
const SQL_TIPOS_OBLIGATORIOS = `
  select t.id, t.codigo, t.nombre
  from public.tipos_documento t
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
      `select id from public.profesionales
       where tenant_id = $1 and id = $2 and eliminado_en is null`,
      [tenantId, profesionalId],
    );
    return Boolean(filas[0]);
  }

  async existeTipo(trx: Trx, tenantId: string, tipoDocumentoId: string): Promise<boolean> {
    const filas = await trx.query<{ id: string }>(
      `select id from public.tipos_documento
       where tenant_id = $1 and id = $2 and eliminado_en is null`,
      [tenantId, tipoDocumentoId],
    );
    return Boolean(filas[0]);
  }

  async insertar(
    trx: Trx,
    tenantId: string,
    e: {
      profesionalId: string;
      tipoDocumentoId: string;
      estado: EstadoDocumento;
      anio: number | null;
      presentadoEn: string | null;
    },
  ): Promise<DocumentoEntity> {
    try {
      const filas = await trx.query<{ id: string }>(
        `insert into public.documentos (
           tenant_id, profesional_id, tipo_documento_id, estado, anio, presentado_en
         ) values ($1, $2, $3, $4, $5, $6)
         returning id`,
        [tenantId, e.profesionalId, e.tipoDocumentoId, e.estado, e.anio, e.presentadoEn],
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
    cambios: { estado?: EstadoDocumento; anio?: number; presentadoEn?: string },
  ): Promise<void> {
    const columnas = { estado: 'estado', anio: 'anio', presentadoEn: 'presentado_en' } as const;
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
        `update public.documentos
         set ${partes.join(', ')}
         where tenant_id = $1 and id = $2 and eliminado_en is null`,
        params,
      );
    } catch (error) {
      traducirViolacionDocumento(error);
    }
  }

  /**
   * Profesionales con al menos un tipo obligatorio faltante (RN-1.4),
   * ordenados por nombreCompleto,id con cursor.
   */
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
       from public.profesionales p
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
        e.anio ?? null,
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

  /** Tipos obligatorios faltantes de un legajo puntual, con la misma regla. */
  async tiposFaltantesDeProfesional(
    trx: Trx,
    tenantId: string,
    profesionalId: string,
    e: { tipoDocumentoId?: string; anio?: number },
  ): Promise<TipoFaltanteEntity[]> {
    return trx.query<TipoFaltanteEntity>(
      `select t.id, t.codigo, t.nombre
       from public.profesionales p
       cross join (${SQL_TIPOS_OBLIGATORIOS}) t
       where p.tenant_id = $1
         and p.id = $5
         and p.eliminado_en is null
         and ($2::text is null or p.estado_habilitacion = $2)
         and ${SQL_TIPO_FALTANTE}
       order by t.codigo`,
      [tenantId, null, e.tipoDocumentoId ?? null, e.anio ?? null, profesionalId],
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
