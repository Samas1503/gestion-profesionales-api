import { Injectable } from '@nestjs/common';
import { Trx } from '../../../database/db-driver';
import { ErrorDeBaseDeDatos } from '../../../database/errores-base-de-datos';
import { ErrorDeDominio } from '../../../common/errors/error-de-dominio';
import {
  DeclaracionJuradaEntidad,
  DeclaracionJuradaTextoEntidad,
  EstadoDeclaracion,
  ModalidadAtencion,
} from '../entities/declaracion-jurada.entity';

type FilaTexto = {
  id: string;
  version: number;
  texto: string;
  vigente: boolean;
  created_at: unknown;
};

type FilaDeclaracion = {
  id: string;
  profesional_id: string;
  texto_id: string;
  texto_version: number;
  texto_snapshot: string;
  modalidad: ModalidadAtencion;
  detalle: string | null;
  metodo: string;
  evidencia: { ip?: string | null; userAgent?: string | null } | string;
  usuario_id: string;
  aceptada_en: unknown;
  estado: EstadoDeclaracion;
};

function fechaHora(valor: unknown): string {
  if (valor instanceof Date) return valor.toISOString();
  const texto = String(valor);
  const convertida = new Date(texto);
  return Number.isNaN(convertida.getTime()) ? texto : convertida.toISOString();
}

function evidenciaDe(valor: FilaDeclaracion['evidencia']): {
  ip: string | null;
  userAgent: string | null;
} {
  const crudo = typeof valor === 'string' ? JSON.parse(valor) : valor;
  return {
    ip: typeof crudo?.ip === 'string' ? crudo.ip : null,
    userAgent: typeof crudo?.userAgent === 'string' ? crudo.userAgent : null,
  };
}

function entidadTexto(f: FilaTexto): DeclaracionJuradaTextoEntidad {
  return {
    id: f.id,
    version: Number(f.version),
    texto: f.texto,
    vigente: f.vigente,
    creadoEn: fechaHora(f.created_at),
  };
}

function entidad(f: FilaDeclaracion): DeclaracionJuradaEntidad {
  return {
    id: f.id,
    profesionalId: f.profesional_id,
    textoId: f.texto_id,
    textoVersion: Number(f.texto_version),
    textoSnapshot: f.texto_snapshot,
    modalidad: f.modalidad,
    detalle: f.detalle,
    metodo: f.metodo,
    evidencia: evidenciaDe(f.evidencia),
    usuarioId: f.usuario_id,
    aceptadaEn: fechaHora(f.aceptada_en),
    estado: f.estado,
  };
}

/**
 * PGlite entrega el error crudo dentro de la transacción y el driver lo
 * normaliza al hacer rollback: se reconocen ambas formas.
 */
function esUnicidad(error: unknown): boolean {
  if (error instanceof ErrorDeBaseDeDatos) return error.codigo === '23505';
  return (error as { code?: unknown })?.code === '23505';
}

const COLUMNAS = `id, profesional_id, texto_id, texto_version, texto_snapshot, modalidad,
  detalle, metodo, evidencia, usuario_id, aceptada_en, estado`;

@Injectable()
export class DeclaracionesJuradasRepository {
  // ── Textos configurables ────────────────────────────────────────────────

  async textoVigente(trx: Trx, tenantId: string): Promise<DeclaracionJuradaTextoEntidad | null> {
    const filas = await trx.query<FilaTexto>(
      `select id, version, texto, vigente, created_at
       from declaracion_jurada_textos
       where tenant_id = $1 and vigente
       order by version desc
       limit 1`,
      [tenantId],
    );
    return filas[0] ? entidadTexto(filas[0]) : null;
  }

  async listarTextos(
    trx: Trx,
    tenantId: string,
    e: { limite: number; cursor: { k: string; id: string } | null },
  ): Promise<DeclaracionJuradaTextoEntidad[]> {
    const filas = await trx.query<FilaTexto>(
      `select id, version, texto, vigente, created_at
       from declaracion_jurada_textos
       where tenant_id = $1
         and (
           $2::int is null
           or version < $2
           or (version = $2 and id > $3::uuid)
         )
       order by version desc, id
       limit $4`,
      [tenantId, e.cursor ? Number(e.cursor.k) : null, e.cursor?.id ?? null, e.limite],
    );
    return filas.map(entidadTexto);
  }

  async maximaVersionTexto(trx: Trx, tenantId: string): Promise<number> {
    const filas = await trx.query<{ maxima: number | null }>(
      'select max(version) as maxima from declaracion_jurada_textos where tenant_id = $1',
      [tenantId],
    );
    return filas[0]?.maxima === null || filas[0]?.maxima === undefined
      ? 0
      : Number(filas[0].maxima);
  }

  async insertarTextoVigente(
    trx: Trx,
    tenantId: string,
    e: { version: number; texto: string; creadoPor: string },
  ): Promise<DeclaracionJuradaTextoEntidad> {
    // La nueva versión y la conmutación de vigencia son una sola unidad
    // transaccional: jamás quedan dos vigentes ni ninguna.
    await trx.query(
      `update declaracion_jurada_textos set vigente = false
       where tenant_id = $1 and vigente`,
      [tenantId],
    );
    const filas = await trx.query<FilaTexto>(
      `insert into declaracion_jurada_textos(tenant_id, version, texto, vigente, creado_por)
       values($1,$2,$3,true,$4)
       returning id, version, texto, vigente, created_at`,
      [tenantId, e.version, e.texto, e.creadoPor],
    );
    return entidadTexto(filas[0]);
  }

  // ── Declaraciones firmadas ──────────────────────────────────────────────

  async buscarPorId(
    trx: Trx,
    tenantId: string,
    id: string,
  ): Promise<DeclaracionJuradaEntidad | null> {
    const filas = await trx.query<FilaDeclaracion>(
      `select ${COLUMNAS} from declaraciones_juradas
       where tenant_id = $1 and id = $2`,
      [tenantId, id],
    );
    return filas[0] ? entidad(filas[0]) : null;
  }

  async listar(
    trx: Trx,
    tenantId: string,
    e: {
      profesionalId?: string;
      estado?: EstadoDeclaracion;
      limite: number;
      cursor: { k: string; id: string } | null;
    },
  ): Promise<DeclaracionJuradaEntidad[]> {
    const filas = await trx.query<FilaDeclaracion>(
      `select ${COLUMNAS} from declaraciones_juradas
       where tenant_id = $1
         and ($2::uuid is null or profesional_id = $2)
         and ($3::text is null or estado = $3)
         and (
           $4::timestamptz is null
           or aceptada_en < $4
           or (aceptada_en = $4 and id > $5::uuid)
         )
       order by aceptada_en desc, id
       limit $6`,
      [
        tenantId,
        e.profesionalId ?? null,
        e.estado ?? null,
        e.cursor?.k ?? null,
        e.cursor?.id ?? null,
        e.limite,
      ],
    );
    return filas.map(entidad);
  }

  /**
   * Presenta una nueva declaración: inserta la versión firmada y marca la
   * vigente anterior como reemplazada en la misma transacción. El trigger de
   * la tabla garantiza que esa sea la única mutación posible.
   */
  async presentar(
    trx: Trx,
    tenantId: string,
    e: {
      profesionalId: string;
      textoId: string;
      textoVersion: number;
      textoSnapshot: string;
      modalidad: ModalidadAtencion;
      detalle: string | null;
      metodo: string;
      evidencia: { ip: string | null; userAgent: string | null };
      usuarioId: string;
    },
  ): Promise<DeclaracionJuradaEntidad> {
    try {
      await trx.query(
        `update declaraciones_juradas set estado = 'reemplazada'
         where tenant_id = $1 and profesional_id = $2 and estado = 'vigente'`,
        [tenantId, e.profesionalId],
      );
      const filas = await trx.query<{ id: string }>(
        `insert into declaraciones_juradas(
           tenant_id, profesional_id, texto_id, texto_version, texto_snapshot,
           modalidad, detalle, metodo, evidencia, usuario_id
         ) values($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10)
         returning id`,
        [
          tenantId,
          e.profesionalId,
          e.textoId,
          e.textoVersion,
          e.textoSnapshot,
          e.modalidad,
          e.detalle,
          e.metodo,
          JSON.stringify(e.evidencia),
          e.usuarioId,
        ],
      );
      const creada = await this.buscarPorId(trx, tenantId, filas[0].id);
      if (!creada) throw new ErrorDeDominio('ERROR_INTERNO');
      return creada;
    } catch (error) {
      // Carrera de dos presentaciones simultáneas del mismo profesional.
      if (esUnicidad(error))
        throw new ErrorDeDominio('CONFLICTO', 'Ya existe una declaración vigente');
      throw error;
    }
  }
}
