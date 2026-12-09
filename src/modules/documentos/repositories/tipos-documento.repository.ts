import { Injectable } from '@nestjs/common';
import { Trx } from '../../../database/db-driver';
import { traducirViolacion } from '../../../database/errores-base-de-datos';
import { ErrorDeDominio } from '../../../common/errors/error-de-dominio';
import { TipoDocumentoEntity } from '../entities/tipo-documento.entity';

type FilaTipo = {
  id: string;
  codigo: string;
  nombre: string;
  obligatorio: boolean;
  created_at: string | Date;
  updated_at: string | Date;
};

function iso(valor: string | Date): string {
  if (valor instanceof Date) return valor.toISOString();
  const convertida = new Date(valor);
  return Number.isNaN(convertida.getTime()) ? valor : convertida.toISOString();
}

function entidad(f: FilaTipo): TipoDocumentoEntity {
  return {
    id: f.id,
    codigo: f.codigo,
    nombre: f.nombre,
    obligatorio: f.obligatorio,
    creadoEn: iso(f.created_at),
    actualizadoEn: iso(f.updated_at),
  };
}

const MAPA_CODIGO = {
  tipos_documento_codigo_vigente: 'CODIGO_DUPLICADO',
  tipos_documento_tenant_id_codigo_key: 'CODIGO_DUPLICADO',
} as const;

/**
 * PGlite entrega el error crudo dentro de la transacción y el driver lo
 * normaliza al hacer rollback: se reconocen ambas formas.
 */
function traducirViolacionTipo(error: unknown): never {
  const crudo = error as { constraint?: unknown };
  if (typeof crudo?.constraint === 'string' && crudo.constraint in MAPA_CODIGO) {
    throw new ErrorDeDominio('CODIGO_DUPLICADO');
  }
  traducirViolacion(error, MAPA_CODIGO);
}

const COLUMNAS = 'id, codigo, nombre, obligatorio, created_at, updated_at';

@Injectable()
export class TiposDocumentoRepository {
  async listar(
    trx: Trx,
    tenantId: string,
    e: { cursor: { k: string; id: string } | null; limite: number },
  ): Promise<TipoDocumentoEntity[]> {
    const filas = await trx.query<FilaTipo>(
      `select ${COLUMNAS}
       from public.tipos_documento
       where tenant_id = $1
         and eliminado_en is null
         and (
           $2::text is null
           or codigo > $2
           or (codigo = $2 and id > $3::uuid)
         )
       order by codigo, id
       limit $4`,
      [tenantId, e.cursor?.k ?? null, e.cursor?.id ?? null, e.limite],
    );
    return filas.map(entidad);
  }

  async buscarPorId(trx: Trx, tenantId: string, id: string): Promise<TipoDocumentoEntity | null> {
    const filas = await trx.query<FilaTipo>(
      `select ${COLUMNAS}
       from public.tipos_documento
       where tenant_id = $1 and id = $2 and eliminado_en is null`,
      [tenantId, id],
    );
    return filas[0] ? entidad(filas[0]) : null;
  }

  async insertar(
    trx: Trx,
    tenantId: string,
    e: { codigo: string; nombre: string; obligatorio: boolean },
  ): Promise<TipoDocumentoEntity> {
    try {
      const filas = await trx.query<FilaTipo>(
        `insert into public.tipos_documento (tenant_id, codigo, nombre, obligatorio)
         values ($1, $2, $3, $4)
         returning ${COLUMNAS}`,
        [tenantId, e.codigo, e.nombre, e.obligatorio],
      );
      return entidad(filas[0]);
    } catch (error) {
      traducirViolacionTipo(error);
    }
  }

  async actualizar(
    trx: Trx,
    tenantId: string,
    id: string,
    cambios: { codigo?: string; nombre?: string; obligatorio?: boolean },
  ): Promise<void> {
    const columnas = { codigo: 'codigo', nombre: 'nombre', obligatorio: 'obligatorio' } as const;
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
        `update public.tipos_documento
         set ${partes.join(', ')}
         where tenant_id = $1 and id = $2 and eliminado_en is null`,
        params,
      );
    } catch (error) {
      traducirViolacionTipo(error);
    }
  }
}
