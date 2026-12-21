import { Injectable } from '@nestjs/common';
import { Trx } from '../../../database/db-driver';
import { EstadoSugerencia, SugerenciaEntity, TipoSugerencia } from '../entities/sugerencia.entity';

type FilaSugerencia = {
  id: string;
  tipo: TipoSugerencia;
  texto: string;
  estado: EstadoSugerencia;
  autor_profesional_id: string;
  autor_nombre_completo: string;
  respuesta: string | null;
  respondida_por: string | null;
  respondida_en: unknown;
  cerrada_en: unknown;
  created_at: unknown;
};

function fechaHora(valor: unknown): string | null {
  if (valor === null || valor === undefined) return null;
  if (valor instanceof Date) return valor.toISOString();
  const fecha = new Date(String(valor));
  return Number.isNaN(fecha.getTime()) ? String(valor) : fecha.toISOString();
}

function entidad(f: FilaSugerencia): SugerenciaEntity {
  return {
    id: f.id,
    tipo: f.tipo,
    texto: f.texto,
    estado: f.estado,
    autor: { profesionalId: f.autor_profesional_id, nombreCompleto: f.autor_nombre_completo },
    respuesta: f.respuesta,
    respondidaPor: f.respondida_por,
    respondidaEn: fechaHora(f.respondida_en),
    cerradaEn: fechaHora(f.cerrada_en),
    creadoEn: fechaHora(f.created_at) ?? '',
  };
}

const SELECT_SUGERENCIA = `
  select s.id, s.tipo, s.texto, s.estado, s.autor_profesional_id,
         p.nombre_completo as autor_nombre_completo,
         s.respuesta, s.respondida_por, s.respondida_en, s.cerrada_en, s.created_at
  from sugerencias s
  join profesionales p
    on p.tenant_id = s.tenant_id and p.id = s.autor_profesional_id
`;

@Injectable()
export class SugerenciasRepository {
  async mostrarAutor(trx: Trx, tenantId: string): Promise<boolean> {
    const filas = await trx.query<{ valor: string | null }>(
      `select datos->'sugerencias'->>'mostrarAutor' as valor
       from configuracion where tenant_id = $1`,
      [tenantId],
    );
    return filas[0]?.valor !== 'false';
  }

  async autorNombre(trx: Trx, tenantId: string, profesionalId: string): Promise<string | null> {
    const filas = await trx.query<{ nombre_completo: string }>(
      `select nombre_completo from profesionales
       where tenant_id = $1 and id = $2 and eliminado_en is null`,
      [tenantId, profesionalId],
    );
    return filas[0]?.nombre_completo ?? null;
  }

  async insertar(
    trx: Trx,
    tenantId: string,
    e: { id: string; tipo: TipoSugerencia; texto: string; autorProfesionalId: string },
  ): Promise<void> {
    await trx.query(
      `insert into sugerencias(id, tenant_id, tipo, texto, autor_profesional_id, estado)
       values ($1,$2,$3,$4,$5,'nueva')`,
      [e.id, tenantId, e.tipo, e.texto, e.autorProfesionalId],
    );
  }

  async listar(
    trx: Trx,
    tenantId: string,
    e: {
      estado?: EstadoSugerencia;
      tipo?: TipoSugerencia;
      cursor: { k: string; id: string } | null;
      limite: number;
    },
  ): Promise<SugerenciaEntity[]> {
    const filas = await trx.query<FilaSugerencia>(
      `${SELECT_SUGERENCIA}
       where s.tenant_id = $1
         and ($2::text is null or s.estado = $2)
         and ($3::text is null or s.tipo = $3)
         and (
           $4::timestamptz is null
           or (s.created_at, s.id) < ($4::timestamptz, $5::uuid)
         )
       order by s.created_at desc, s.id desc
       limit $6`,
      [
        tenantId,
        e.estado ?? null,
        e.tipo ?? null,
        e.cursor?.k ?? null,
        e.cursor?.id ?? null,
        e.limite,
      ],
    );
    return filas.map(entidad);
  }

  async buscarPorId(trx: Trx, tenantId: string, id: string): Promise<SugerenciaEntity | null> {
    const filas = await trx.query<FilaSugerencia>(
      `${SELECT_SUGERENCIA}
       where s.tenant_id = $1 and s.id = $2`,
      [tenantId, id],
    );
    return filas[0] ? entidad(filas[0]) : null;
  }

  async buscarParaActualizar(
    trx: Trx,
    tenantId: string,
    id: string,
  ): Promise<SugerenciaEntity | null> {
    const filas = await trx.query<FilaSugerencia>(
      `${SELECT_SUGERENCIA}
       where s.tenant_id = $1 and s.id = $2
       for update of s`,
      [tenantId, id],
    );
    return filas[0] ? entidad(filas[0]) : null;
  }

  async actualizarGestion(
    trx: Trx,
    tenantId: string,
    id: string,
    cambios: {
      estado?: EstadoSugerencia;
      respuesta?: string;
      respondidaPor?: string;
      actualizarRespuestaEn?: boolean;
      cerrar?: boolean;
    },
  ): Promise<void> {
    const partes: string[] = [];
    const params: unknown[] = [tenantId, id];
    if (cambios.estado !== undefined) {
      params.push(cambios.estado);
      partes.push(`estado = $${params.length}`);
    }
    if (cambios.respuesta !== undefined) {
      params.push(cambios.respuesta);
      partes.push(`respuesta = $${params.length}`);
    }
    if (cambios.respondidaPor !== undefined) {
      params.push(cambios.respondidaPor);
      partes.push(`respondida_por = $${params.length}`);
    }
    if (cambios.actualizarRespuestaEn) partes.push('respondida_en = now()');
    if (cambios.cerrar) partes.push('cerrada_en = now()');
    if (!partes.length) return;
    await trx.query(
      `update sugerencias set ${partes.join(', ')} where tenant_id = $1 and id = $2`,
      params,
    );
  }
}
