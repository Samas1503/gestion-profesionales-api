import { Injectable } from '@nestjs/common';
import { ErrorDeDominio } from '../../../common/errors/error-de-dominio';
import { Trx } from '../../../database/db-driver';
import { ErrorDeBaseDeDatos, traducirViolacion } from '../../../database/errores-base-de-datos';
import {
  FormacionCambiosEntity,
  FormacionEntity,
  TipoFormacion,
} from '../entities/formacion.entity';

type FilaFormacion = {
  id: string;
  tipo: TipoFormacion;
  titulo: string;
  institucion: string;
  fecha: unknown;
  anio: number | string | null;
  horas: number | string | null;
  detalle: string | null;
  documento_id: string | null;
  tiene_respaldo: boolean;
};

function fechaDeBase(valor: unknown): string | null {
  if (valor === null || valor === undefined || valor === '') return null;
  if (valor instanceof Date) return valor.toISOString().slice(0, 10);
  return String(valor).slice(0, 10);
}

function numeroONull(valor: number | string | null): number | null {
  return valor === null ? null : Number(valor);
}

function entidad(f: FilaFormacion): FormacionEntity {
  return {
    id: f.id,
    tipo: f.tipo,
    titulo: f.titulo,
    institucion: f.institucion,
    fecha: fechaDeBase(f.fecha),
    anio: numeroONull(f.anio),
    horas: numeroONull(f.horas),
    detalle: f.detalle,
    documentoId: f.documento_id,
    tieneRespaldo: Boolean(f.tiene_respaldo),
  };
}

const CAMPOS = `f.id, f.tipo, f.titulo, f.institucion, f.fecha, f.anio, f.horas, f.detalle,
  f.documento_id,
  (
    f.documento_id is not null
    and exists (
      select 1 from public.documentos d
      where d.tenant_id = f.tenant_id
        and d.profesional_id = f.profesional_id
        and d.id = f.documento_id
        and d.estado = 'presentado'
        and d.eliminado_en is null
    )
  ) as tiene_respaldo`;

function traducirReferencia(error: unknown): never {
  if (error instanceof ErrorDeBaseDeDatos && error.codigo === '23503') {
    throw new ErrorDeDominio('REFERENCIA_INVALIDA');
  }
  traducirViolacion(error, {
    formaciones_tenant_id_profesional_id_fkey: 'REFERENCIA_INVALIDA',
    formaciones_tenant_id_profesional_id_documento_id_fkey: 'REFERENCIA_INVALIDA',
  });
}

@Injectable()
export class FormacionRepository {
  async profesionalExiste(trx: Trx, tenantId: string, profesionalId: string): Promise<boolean> {
    const filas = await trx.query<{ id: string }>(
      `select id from public.profesionales
       where tenant_id = $1 and id = $2 and eliminado_en is null`,
      [tenantId, profesionalId],
    );
    return filas.length > 0;
  }

  /** El respaldo tiene que ser un documento vigente del mismo profesional y tenant. */
  async buscarDocumentoDelProfesional(
    trx: Trx,
    tenantId: string,
    profesionalId: string,
    documentoId: string,
  ): Promise<{ id: string; estado: 'presentado' | 'faltante' } | null> {
    const filas = await trx.query<{ id: string; estado: 'presentado' | 'faltante' }>(
      `select id, estado from public.documentos
       where tenant_id = $1 and profesional_id = $2 and id = $3 and eliminado_en is null`,
      [tenantId, profesionalId, documentoId],
    );
    return filas[0] ?? null;
  }

  async buscarPorId(
    trx: Trx,
    tenantId: string,
    profesionalId: string,
    id: string,
  ): Promise<FormacionEntity | null> {
    const filas = await trx.query<FilaFormacion>(
      `select ${CAMPOS}
       from public.formaciones f
       where f.tenant_id = $1 and f.profesional_id = $2 and f.id = $3
         and f.eliminado_en is null`,
      [tenantId, profesionalId, id],
    );
    return filas[0] ? entidad(filas[0]) : null;
  }

  /** Incluye eliminadas; debe correr en una transacción con verEliminados. */
  async buscarPorIdInclusoEliminada(
    trx: Trx,
    tenantId: string,
    profesionalId: string,
    id: string,
  ): Promise<FormacionEntity | null> {
    const filas = await trx.query<FilaFormacion>(
      `select ${CAMPOS}
       from public.formaciones f
       where f.tenant_id = $1 and f.profesional_id = $2 and f.id = $3`,
      [tenantId, profesionalId, id],
    );
    return filas[0] ? entidad(filas[0]) : null;
  }

  async insertar(
    trx: Trx,
    tenantId: string,
    profesionalId: string,
    e: {
      tipo: TipoFormacion;
      titulo: string;
      institucion: string;
      fecha: string | null;
      anio: number | null;
      horas: number | null;
      detalle: string | null;
      documentoId: string | null;
    },
  ): Promise<FormacionEntity> {
    try {
      const filas = await trx.query<{ id: string }>(
        `insert into public.formaciones(
           tenant_id, profesional_id, tipo, titulo, institucion, fecha, anio, horas, detalle, documento_id
         ) values ($1,$2,$3,$4,$5,$6::date,$7,$8,$9,$10::uuid)
         returning id`,
        [
          tenantId,
          profesionalId,
          e.tipo,
          e.titulo,
          e.institucion,
          e.fecha,
          e.anio,
          e.horas,
          e.detalle,
          e.documentoId,
        ],
      );
      const creada = await this.buscarPorId(trx, tenantId, profesionalId, filas[0].id);
      if (!creada) throw new Error('La formación insertada no pudo leerse en la transacción');
      return creada;
    } catch (error) {
      traducirReferencia(error);
    }
  }

  async actualizar(
    trx: Trx,
    tenantId: string,
    profesionalId: string,
    id: string,
    cambios: FormacionCambiosEntity,
  ): Promise<FormacionEntity | null> {
    const columnas: Record<keyof FormacionCambiosEntity, string> = {
      tipo: 'tipo',
      titulo: 'titulo',
      institucion: 'institucion',
      fecha: 'fecha',
      anio: 'anio',
      horas: 'horas',
      detalle: 'detalle',
      documentoId: 'documento_id',
    };
    const castPorCampo: Partial<Record<keyof FormacionCambiosEntity, string>> = {
      fecha: '::date',
      anio: '::smallint',
      horas: '::integer',
      documentoId: '::uuid',
    };
    const partes: string[] = [];
    const params: unknown[] = [tenantId, profesionalId, id];
    for (const campo of Object.keys(columnas) as (keyof FormacionCambiosEntity)[]) {
      if (!(campo in cambios) || cambios[campo] === undefined) continue;
      params.push(cambios[campo]);
      partes.push(`${columnas[campo]} = $${params.length}${castPorCampo[campo] ?? ''}`);
    }
    if (!partes.length) return this.buscarPorId(trx, tenantId, profesionalId, id);
    try {
      const filas = await trx.query<{ id: string }>(
        `update public.formaciones
         set ${partes.join(', ')}
         where tenant_id = $1 and profesional_id = $2 and id = $3 and eliminado_en is null
         returning id`,
        params,
      );
      if (!filas[0]) return null;
      return this.buscarPorId(trx, tenantId, profesionalId, id);
    } catch (error) {
      traducirReferencia(error);
    }
  }

  /**
   * Replica el patrón de borrarLogico (SELECT FOR UPDATE del vigente y UPDATE
   * sin RETURNING) porque `formaciones` todavía no está en la lista blanca
   * compartida. Pedido al integrador: agregarla en TABLAS_CON_BORRADO_LOGICO.
   */
  async borrarLogico(
    trx: Trx,
    tenantId: string,
    profesionalId: string,
    id: string,
    motivo: string | undefined,
    userId: string,
  ): Promise<void> {
    const vigente = await trx.query<{ id: string }>(
      `select id from public.formaciones
       where tenant_id = $1 and profesional_id = $2 and id = $3 and eliminado_en is null
       for update`,
      [tenantId, profesionalId, id],
    );
    if (!vigente.length) throw new ErrorDeDominio('NO_ENCONTRADO');
    await trx.query(
      `update public.formaciones
       set eliminado_en = now(), eliminado_por = $4, motivo_eliminacion = $5
       where tenant_id = $1 and profesional_id = $2 and id = $3`,
      [tenantId, profesionalId, id, userId, motivo ?? null],
    );
  }

  /** Replica el patrón de restaurar hasta que la tabla entre en la lista blanca compartida. */
  async restaurar(trx: Trx, tenantId: string, profesionalId: string, id: string): Promise<void> {
    const filas = await trx.query<{ id: string; eliminado_en: unknown }>(
      `select id, eliminado_en from public.formaciones
       where tenant_id = $1 and profesional_id = $2 and id = $3
       for update`,
      [tenantId, profesionalId, id],
    );
    if (!filas.length) throw new ErrorDeDominio('NO_ENCONTRADO');
    if (filas[0].eliminado_en === null) throw new ErrorDeDominio('NO_ESTA_ELIMINADO');
    await trx.query(
      `update public.formaciones
       set eliminado_en = null, eliminado_por = null, motivo_eliminacion = null
       where tenant_id = $1 and profesional_id = $2 and id = $3`,
      [tenantId, profesionalId, id],
    );
  }
}
