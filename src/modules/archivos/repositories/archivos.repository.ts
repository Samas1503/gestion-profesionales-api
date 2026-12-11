import { Injectable } from '@nestjs/common';
import { Trx } from '../../../database/db-driver';
import { ArchivoEntity, ContextoArchivo } from '../entities/archivo.entity';

type Fila = {
  id: string;
  contexto: ContextoArchivo;
  entidad_tipo: string | null;
  entidad_id: string | null;
  nombre_original: string;
  mime_type: string;
  extension: string;
  tamano_bytes: number;
  sha256: string;
  ruta_relativa: string;
  subido_por: string | null;
  created_at: string | Date;
  updated_at: string | Date;
};

function iso(valor: string | Date): string {
  return valor instanceof Date ? valor.toISOString() : new Date(valor).toISOString();
}

export function mapearArchivo(f: Fila): ArchivoEntity {
  return {
    id: f.id,
    contexto: f.contexto,
    entidadTipo: f.entidad_tipo,
    entidadId: f.entidad_id,
    nombreOriginal: f.nombre_original,
    mimeType: f.mime_type,
    extension: f.extension,
    tamanoBytes: Number(f.tamano_bytes),
    sha256: f.sha256,
    rutaRelativa: f.ruta_relativa,
    subidoPor: f.subido_por,
    creadoEn: iso(f.created_at),
    actualizadoEn: iso(f.updated_at),
  };
}

const SELECT = `select id, contexto, entidad_tipo, entidad_id, nombre_original, mime_type,
 extension, tamano_bytes, sha256, ruta_relativa, subido_por, created_at, updated_at
 from archivos`;

@Injectable()
export class ArchivosRepository {
  async insertar(
    trx: Trx,
    e: Omit<ArchivoEntity, 'creadoEn' | 'actualizadoEn'>,
  ): Promise<ArchivoEntity> {
    const filas = await trx.query<Fila>(
      `insert into archivos
       (id, tenant_id, contexto, entidad_tipo, entidad_id, nombre_original, mime_type,
        extension, tamano_bytes, sha256, ruta_relativa, subido_por)
       values ($1, (select app.current_tenant_id()), $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       returning *`,
      [
        e.id,
        e.contexto,
        e.entidadTipo,
        e.entidadId,
        e.nombreOriginal,
        e.mimeType,
        e.extension,
        e.tamanoBytes,
        e.sha256,
        e.rutaRelativa,
        e.subidoPor,
      ],
    );
    return mapearArchivo(filas[0]);
  }

  /**
   * Tipo del contenido referenciado por entidadTipo='contenido' (para validar
   * la coherencia contexto↔tipo al subir). null si no existe o está eliminado.
   * RLS aplica: un rol que no ve el contenido no puede adjuntarle archivos.
   */
  async tipoDeContenido(trx: Trx, contenidoId: string): Promise<string | null> {
    const filas = await trx.query<{ tipo: string }>(
      `select c.tipo from contenidos c
       where c.tenant_id = (select app.current_tenant_id())
         and c.id = $1 and c.eliminado_en is null`,
      [contenidoId],
    );
    return filas[0]?.tipo ?? null;
  }

  async buscarPorId(trx: Trx, id: string): Promise<ArchivoEntity | null> {
    const filas = await trx.query<Fila>(`${SELECT} where id=$1`, [id]);
    return filas[0] ? mapearArchivo(filas[0]) : null;
  }

  async listar(
    trx: Trx,
    filtros: {
      contexto?: ContextoArchivo;
      entidadTipo?: string;
      entidadId?: string;
      profesionalIdPropio?: string | null;
      limite: number;
    },
  ): Promise<ArchivoEntity[]> {
    const where: string[] = [];
    const params: unknown[] = [];
    const agregar = (condicion: string, valor: unknown) => {
      params.push(valor);
      where.push(condicion.replace('?', `$${params.length}`));
    };
    if (filtros.contexto) agregar('contexto = ?', filtros.contexto);
    if (filtros.entidadTipo) agregar('entidad_tipo = ?', filtros.entidadTipo);
    if (filtros.entidadId) agregar('entidad_id = ?', filtros.entidadId);
    if (filtros.profesionalIdPropio) {
      params.push(filtros.profesionalIdPropio);
      const indice = params.length;
      where.push(`(contexto like 'contenidos/%' or entidad_id = $${indice})`);
    }
    params.push(filtros.limite);
    const sql = `${SELECT}${where.length ? ` where ${where.join(' and ')}` : ''}
      order by created_at desc, id desc limit $${params.length}`;
    return (await trx.query<Fila>(sql, params)).map(mapearArchivo);
  }
}
