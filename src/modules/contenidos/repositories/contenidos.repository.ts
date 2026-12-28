import { Injectable } from '@nestjs/common';
import { Trx } from '../../../database/db-driver';
import {
  ContenidoEntidad,
  ContenidoPublicoEntidad,
  ConvocatoriaPublicaEntidad,
  DisertantePublicoEntidad,
  TipoContenido,
} from '../entities/contenido.entity';

type FilaContenido = {
  id: string;
  tipo: TipoContenido;
  titulo: string;
  cuerpo: string | null;
  inicio: string | Date | null;
  fin: string | Date | null;
  abierto_otras_provincias: boolean;
  publicado: boolean;
  created_at: string | Date;
  updated_at: string | Date;
};

type FilaPublica = Omit<FilaContenido, 'publicado' | 'created_at' | 'updated_at'> & {
  tiene_portada: boolean;
};

/** Portada cruda resuelta por la función SECURITY DEFINER tenant-local. */
export type PortadaArchivo = {
  mimeType: string;
  tamanoBytes: number;
  rutaRelativa: string;
};

function iso(valor: string | Date | null): string | null {
  if (valor === null) return null;
  return valor instanceof Date ? valor.toISOString() : new Date(valor).toISOString();
}

export function mapearFila(f: FilaContenido): ContenidoEntidad {
  return {
    id: f.id,
    tipo: f.tipo,
    titulo: f.titulo,
    cuerpo: f.cuerpo,
    inicio: iso(f.inicio),
    fin: iso(f.fin),
    abiertoOtrasProvincias: f.abierto_otras_provincias,
    publicado: f.publicado,
    creadoEn: iso(f.created_at) as string,
    actualizadoEn: iso(f.updated_at) as string,
  };
}

function mapearFilaPublica(f: FilaPublica): ContenidoPublicoEntidad {
  return {
    id: f.id,
    tipo: f.tipo,
    titulo: f.titulo,
    cuerpo: f.cuerpo,
    inicio: iso(f.inicio),
    fin: iso(f.fin),
    abiertoOtrasProvincias: f.abierto_otras_provincias,
    tienePortada: f.tiene_portada,
  };
}

const CAMPOS =
  'id, tipo, titulo, cuerpo, inicio, fin, abierto_otras_provincias, publicado, created_at, updated_at';

@Injectable()
export class ContenidosRepository {
  async tenantIdPorSlug(trx: Trx, slug: string): Promise<string | null> {
    const filas = await trx.query<{ tenant_id_por_slug: string | null }>(
      'select app.tenant_id_por_slug($1)',
      [slug],
    );
    return filas[0]?.tenant_id_por_slug ?? null;
  }

  async insertar(
    trx: Trx,
    tenantId: string,
    e: {
      tipo: TipoContenido;
      titulo: string;
      cuerpo: string | null;
      inicio: string | null;
      fin: string | null;
      abiertoOtrasProvincias: boolean;
      publicado: boolean;
    },
  ): Promise<ContenidoEntidad> {
    const filas = await trx.query<FilaContenido>(
      `insert into contenidos(tenant_id, tipo, titulo, cuerpo, inicio, fin, abierto_otras_provincias, publicado)
       values($1,$2,$3,$4,$5,$6,$7,$8)
       returning ${CAMPOS}`,
      [
        tenantId,
        e.tipo,
        e.titulo,
        e.cuerpo,
        e.inicio,
        e.fin,
        e.abiertoOtrasProvincias,
        e.publicado,
      ],
    );
    return mapearFila(filas[0]);
  }

  async buscarPorId(trx: Trx, tenantId: string, id: string): Promise<ContenidoEntidad | null> {
    const filas = await trx.query<FilaContenido>(
      `select ${CAMPOS} from contenidos
       where tenant_id = $1 and id = $2`,
      [tenantId, id],
    );
    return filas[0] ? mapearFila(filas[0]) : null;
  }

  /** Lista de administración. Sin verEliminados la RLS ya oculta las filas borradas. */
  async listar(
    trx: Trx,
    tenantId: string,
    e: {
      tipo?: TipoContenido;
      publicado?: boolean;
      limite: number;
      cursor: { k: string; id: string } | null;
    },
  ): Promise<ContenidoEntidad[]> {
    const filas = await trx.query<FilaContenido>(
      `select ${CAMPOS} from contenidos
       where tenant_id = $1
         and ($2::text is null or tipo = $2)
         and ($3::boolean is null or publicado = $3)
         and (
           $4::text is null
           or (created_at, id::text) > ($4::timestamptz, $5)
         )
       order by created_at, id
       limit $6`,
      [
        tenantId,
        e.tipo ?? null,
        e.publicado ?? null,
        e.cursor?.k ?? null,
        e.cursor?.id ?? null,
        e.limite,
      ],
    );
    return filas.map(mapearFila);
  }

  async actualizar(
    trx: Trx,
    tenantId: string,
    id: string,
    cambios: {
      tipo?: TipoContenido;
      titulo?: string;
      cuerpo?: string;
      inicio?: string;
      fin?: string;
      abiertoOtrasProvincias?: boolean;
      publicado?: boolean;
    },
  ): Promise<ContenidoEntidad> {
    const filas = await trx.query<FilaContenido>(
      `update contenidos set
         tipo = coalesce($3, tipo),
         titulo = coalesce($4, titulo),
         cuerpo = coalesce($5, cuerpo),
         inicio = coalesce($6, inicio),
         fin = coalesce($7, fin),
         abierto_otras_provincias = coalesce($8, abierto_otras_provincias),
         publicado = coalesce($9, publicado),
         updated_at = now()
       where tenant_id = $1 and id = $2
       returning ${CAMPOS}`,
      [
        tenantId,
        id,
        cambios.tipo ?? null,
        cambios.titulo ?? null,
        cambios.cuerpo ?? null,
        cambios.inicio ?? null,
        cambios.fin ?? null,
        cambios.abiertoOtrasProvincias ?? null,
        cambios.publicado ?? null,
      ],
    );
    return mapearFila(filas[0]);
  }

  /** Listado público vía la función SECURITY DEFINER tenant-local (ADR 0020). */
  async listarPublicos(
    trx: Trx,
    e: {
      tenantId: string;
      tipo: TipoContenido | null;
      abierto: boolean | null;
      vigentes: boolean;
      limite: number;
      despuesInicio: string | null;
      despuesId: string | null;
    },
  ): Promise<ContenidoPublicoEntidad[]> {
    const filas = await trx.query<FilaPublica>(
      `select * from contenidos_publicos($1,$2,$3,$4,$5,$6,$7)`,
      [e.tenantId, e.tipo, e.abierto, e.vigentes, e.limite, e.despuesInicio, e.despuesId],
    );
    return filas.map(mapearFilaPublica);
  }

  /** Detalle público: cero filas si no existe, está borrado o no está publicado. */
  async buscarPublico(
    trx: Trx,
    tenantId: string,
    id: string,
  ): Promise<ContenidoPublicoEntidad | null> {
    const filas = await trx.query<FilaPublica>(`select * from contenido_publico($1,$2)`, [
      tenantId,
      id,
    ]);
    return filas[0] ? mapearFilaPublica(filas[0]) : null;
  }

  /**
   * Portada de administración: la imagen más reciente de archivos vinculada a
   * cada contenido (entidad_tipo='contenido', contexto contenidos/curso o
   * contenidos/evento). Una sola query para toda la página.
   */
  async portadasDe(
    trx: Trx,
    tenantId: string,
    contenidoIds: string[],
  ): Promise<Map<string, string>> {
    if (!contenidoIds.length) return new Map();
    const filas = await trx.query<{ entidad_id: string; id: string }>(
      `select distinct on (a.entidad_id) a.entidad_id, a.id
       from archivos a
       where a.tenant_id = $1
         and a.entidad_tipo = 'contenido'
         and a.entidad_id = any($2::uuid[])
         and a.contexto in ('contenidos/curso', 'contenidos/evento')
         and a.mime_type like 'image/%'
       order by a.entidad_id, a.created_at desc, a.id desc`,
      [tenantId, contenidoIds],
    );
    return new Map(filas.map((f) => [f.entidad_id, f.id]));
  }

  /**
   * Portada pública (bytes): la definer devuelve solo lo que el servidor
   * necesita para streamear; cero filas = mismo 404 que un contenido
   * inexistente o no publicado.
   */
  async portadaPublica(
    trx: Trx,
    tenantId: string,
    contenidoId: string,
  ): Promise<PortadaArchivo | null> {
    const filas = await trx.query<{
      mime_type: string;
      tamano_bytes: number;
      ruta_relativa: string;
    }>(`select mime_type, tamano_bytes, ruta_relativa from contenido_portada($1,$2)`, [
      tenantId,
      contenidoId,
    ]);
    const fila = filas[0];
    if (!fila) return null;
    return {
      mimeType: fila.mime_type,
      tamanoBytes: Number(fila.tamano_bytes),
      rutaRelativa: fila.ruta_relativa,
    };
  }
  /** Disertantes visibles del detalle público, por la definer tenant-local. */
  async disertantesPublicos(
    trx: Trx,
    tenantId: string,
    contenidoId: string,
  ): Promise<DisertantePublicoEntidad[]> {
    const filas = await trx.query<{
      nombre_completo: string;
      titulo_profesional: string | null;
      presentacion: string | null;
      orden: number;
    }>(`select * from contenido_disertantes_publicos($1,$2)`, [tenantId, contenidoId]);
    return filas.map((f) => ({
      nombreCompleto: f.nombre_completo,
      tituloProfesional: f.titulo_profesional,
      presentacion: f.presentacion,
      orden: Number(f.orden),
    }));
  }

  /** Convocatoria pública del curso, o null si no tiene una configurada. */
  async convocatoriaPublica(
    trx: Trx,
    tenantId: string,
    contenidoId: string,
  ): Promise<ConvocatoriaPublicaEntidad | null> {
    const filas = await trx.query<{
      apertura: string | Date;
      cierre: string | Date;
      cupo: number | null;
      destinatarios: string[];
      costo: unknown;
    }>(`select * from curso_convocatoria_publica($1,$2)`, [tenantId, contenidoId]);
    const f = filas[0];
    if (!f) return null;
    return {
      apertura: iso(f.apertura) as string,
      cierre: iso(f.cierre) as string,
      cupo: f.cupo === null ? null : Number(f.cupo),
      destinatarios: f.destinatarios,
      costo: f.costo === null || f.costo === undefined ? null : String(f.costo),
    };
  }
}
