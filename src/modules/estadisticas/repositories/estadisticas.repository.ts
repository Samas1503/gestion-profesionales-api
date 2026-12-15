import { Injectable } from '@nestjs/common';
import { Trx } from '../../../database/db-driver';
import {
  SQL_TIPO_FALTANTE,
  SQL_TIPOS_OBLIGATORIOS,
} from '../../documentos/repositories/documentos.repository';
import { LOCALIDADES_JUJUY } from '../entities/localidades-jujuy';
import {
  ActividadReciente,
  ConteoActividadesPorMes,
  ConteoPorAnio,
  ConteoPorDia,
  ConteoPorEspecialidad,
  ConteoPorLocalidad,
  ConteoPorMes,
  FaltantePorTipo,
  PublicadosBorradores,
} from '../entities/estadisticas.entity';

/**
 * Zona horaria del tablero: los "mes actual", "hoy" y series continuas se
 * computan en la hora del Colegio, no en UTC ni en la del servidor.
 */
const TZ_JUJUY = 'America/Argentina/Jujuy';

// Normaliza texto libre para comparar localidades: minúsculas y sin tildes/ñ.
// translate() evita depender de la extensión unaccent en PGlite/Neon.
const SQL_NORMALIZAR = `lower(translate(%, 'ÁÉÍÓÚÜÑáéíóúüñ', 'AEIOUUNaeiouun'))`;
function normalizar(expr: string): string {
  return SQL_NORMALIZAR.replace('%', expr);
}

/** Escrituras de dominio que terminaron bien (RN: origen dominio => resultado null). */
const SQL_DOMINIO_EXITOSO = `a.origen = 'dominio' and (a.resultado is null or a.resultado = 'exito')`;

export type ResumenLegajos = {
  total: number;
  habilitado: number;
  noHabilitado: number;
  pendiente: number;
  sinFechaAlta: number;
};

export type ResumenCredenciales = { habilitados: number; conCredencialVigente: number };

export type ResumenContenidos = {
  porTipo: Record<string, PublicadosBorradores>;
  proximos: number;
};

@Injectable()
export class EstadisticasRepository {
  /** Año corriente en la zona del tenant (reloj de la base, no del servidor). */
  async anioActual(trx: Trx): Promise<number> {
    const filas = await trx.query<{ anio: number }>(
      `select extract(year from (now() at time zone $1))::int as anio`,
      [TZ_JUJUY],
    );
    return filas[0].anio;
  }

  // -- legajos (base profesional.leer) -------------------------------------

  async resumenLegajos(trx: Trx, tenantId: string): Promise<ResumenLegajos> {
    const filas = await trx.query<{
      total: number;
      habilitado: number;
      no_habilitado: number;
      pendiente: number;
      sin_fecha_alta: number;
    }>(
      `select count(*)::int as total,
              count(*) filter (where p.estado_habilitacion = 'habilitado')::int as habilitado,
              count(*) filter (where p.estado_habilitacion = 'no_habilitado')::int as no_habilitado,
              count(*) filter (where p.estado_habilitacion = 'pendiente')::int as pendiente,
              count(*) filter (where p.fecha_alta_matricula is null)::int as sin_fecha_alta
       from profesionales p
       where p.tenant_id = $1 and p.eliminado_en is null
         and not p.es_prueba`,
      [tenantId],
    );
    return {
      total: filas[0].total,
      habilitado: filas[0].habilitado,
      noHabilitado: filas[0].no_habilitado,
      pendiente: filas[0].pendiente,
      sinFechaAlta: filas[0].sin_fecha_alta,
    };
  }

  async altasPorAnio(trx: Trx, tenantId: string): Promise<ConteoPorAnio[]> {
    return trx.query<ConteoPorAnio>(
      `select extract(year from p.fecha_alta_matricula)::int as anio,
              count(*)::int as cantidad
       from profesionales p
       where p.tenant_id = $1 and p.eliminado_en is null
         and not p.es_prueba
         and p.fecha_alta_matricula is not null
       group by 1
       order by 1`,
      [tenantId],
    );
  }

  /**
   * Localidad derivada de lugar_atencion: primero se busca dentro del texto
   * (sin mayúsculas ni tildes) alguna localidad de la lista de Jujuy —la más
   * larga gana—; si ninguna coincide se toma el último segmento separado por
   * coma; si queda vacío, 'Sin dato'.
   */
  async legajosPorLocalidad(trx: Trx, tenantId: string): Promise<ConteoPorLocalidad[]> {
    return trx.query<ConteoPorLocalidad>(
      `with lugares as (
         select p.id,
                coalesce(p.lugar_atencion, '') as lugar,
                ${normalizar(`coalesce(p.lugar_atencion, '')`)} as lugar_norm
         from profesionales p
         where p.tenant_id = $1 and p.eliminado_en is null
           and not p.es_prueba
       ), localidades as (
         select nombre, ${normalizar('nombre')} as nombre_norm
         from unnest($2::text[]) as nombre
       ), clasificado as (
         select l.id,
                (select lc.nombre
                 from localidades lc
                 where position(lc.nombre_norm in l.lugar_norm) > 0
                 order by length(lc.nombre_norm) desc
                 limit 1) as localidad_catalogo,
                nullif(
                  btrim(
                    (string_to_array(l.lugar, ','))
                      [cardinality(string_to_array(l.lugar, ','))]
                  ),
                  ''
                ) as ultimo_segmento
         from lugares l
       )
       select coalesce(localidad_catalogo, ultimo_segmento, 'Sin dato') as localidad,
              count(*)::int as cantidad
       from clasificado
       group by 1
       order by cantidad desc, localidad`,
      [tenantId, [...LOCALIDADES_JUJUY]],
    );
  }

  async especialidadesConteo(trx: Trx, tenantId: string): Promise<ConteoPorEspecialidad[]> {
    return trx.query<ConteoPorEspecialidad>(
      `select e.especialidad, count(*)::int as cantidad
       from profesionales p
       cross join lateral unnest(p.especialidades) as e(especialidad)
       where p.tenant_id = $1 and p.eliminado_en is null
         and not p.es_prueba
       group by e.especialidad
       order by cantidad desc, e.especialidad`,
      [tenantId],
    );
  }

  // -- credenciales (base credencial.leer) ---------------------------------

  /** Sobre legajos habilitados: vigente = revocada_en y eliminado_en en null. */
  async resumenCredenciales(trx: Trx, tenantId: string): Promise<ResumenCredenciales> {
    const filas = await trx.query<{ habilitados: number; con_credencial_vigente: number }>(
      `select count(*)::int as habilitados,
              count(*) filter (where tiene_vigente)::int as con_credencial_vigente
       from (
         select p.id,
                exists (
                  select 1 from credenciales c
                  where c.tenant_id = p.tenant_id
                    and c.profesional_id = p.id
                    and c.revocada_en is null
                    and c.eliminado_en is null
                ) as tiene_vigente
         from profesionales p
         where p.tenant_id = $1
           and p.eliminado_en is null
           and p.estado_habilitacion = 'habilitado'
           and not p.es_prueba
       ) s`,
      [tenantId],
    );
    return {
      habilitados: filas[0].habilitados,
      conCredencialVigente: filas[0].con_credencial_vigente,
    };
  }

  /** 12 meses continuos terminando en el mes actual (Jujuy), con ceros. */
  async emitidasPorMes(trx: Trx, tenantId: string): Promise<ConteoPorMes[]> {
    return trx.query<ConteoPorMes>(
      `with meses as (
         select generate_series(
           date_trunc('month', (now() at time zone $2)) - interval '11 months',
           date_trunc('month', (now() at time zone $2)),
           interval '1 month'
         ) as mes_inicio
       )
       select to_char(m.mes_inicio, 'YYYY-MM') as mes,
              count(c.id)::int as cantidad
       from meses m
       left join credenciales c
         on c.tenant_id = $1
        and c.eliminado_en is null
        and date_trunc('month', c.emitida_en at time zone $2) = m.mes_inicio
        and exists (
          select 1 from profesionales p
          where p.tenant_id = c.tenant_id
            and p.id = c.profesional_id
            and p.eliminado_en is null
            and p.estado_habilitacion = 'habilitado'
            and not p.es_prueba
        )
       group by m.mes_inicio
       order by m.mes_inicio`,
      [tenantId, TZ_JUJUY],
    );
  }

  // -- documentacion (base documento.leer): RN-1.4 sobre el año pedido ------

  async legajosConFaltantes(trx: Trx, tenantId: string, anio: number): Promise<number> {
    const filas = await trx.query<{ cantidad: number }>(
      `select count(*)::int as cantidad
       from profesionales p
       where p.tenant_id = $1
         and p.eliminado_en is null
         and not p.es_prueba
         and ($2::text is null or p.estado_habilitacion = $2)
         and exists (
           select 1
           from (${SQL_TIPOS_OBLIGATORIOS}) t
           where ${SQL_TIPO_FALTANTE}
         )`,
      [tenantId, null, null, anio],
    );
    return filas[0].cantidad;
  }

  async faltantesPorTipo(trx: Trx, tenantId: string, anio: number): Promise<FaltantePorTipo[]> {
    const filas = await trx.query<{
      id: string;
      codigo: string;
      nombre: string;
      cantidad: number;
    }>(
      `select t.id, t.codigo, t.nombre, count(*)::int as cantidad
       from profesionales p
       cross join (${SQL_TIPOS_OBLIGATORIOS}) t
       where p.tenant_id = $1
         and p.eliminado_en is null
         and not p.es_prueba
         and ($2::text is null or p.estado_habilitacion = $2)
         and ${SQL_TIPO_FALTANTE}
       group by t.id, t.codigo, t.nombre
       order by cantidad desc, t.codigo`,
      [tenantId, null, null, anio],
    );
    return filas.map((f) => ({
      tipoDocumentoId: f.id,
      codigo: f.codigo,
      nombre: f.nombre,
      cantidad: f.cantidad,
    }));
  }

  // -- contenidos (base contenido.leer) ------------------------------------

  async resumenContenidos(trx: Trx, tenantId: string): Promise<ResumenContenidos> {
    const porTipo = await trx.query<{
      tipo: string;
      publicados: number;
      borradores: number;
    }>(
      `select c.tipo,
              count(*) filter (where c.publicado)::int as publicados,
              count(*) filter (where not c.publicado)::int as borradores
       from contenidos c
       where c.tenant_id = $1 and c.eliminado_en is null
       group by c.tipo`,
      [tenantId],
    );
    const proximos = await trx.query<{ cantidad: number }>(
      `select count(*)::int as cantidad
       from contenidos c
       where c.tenant_id = $1
         and c.eliminado_en is null
         and c.publicado
         and c.tipo in ('curso', 'evento')
         and coalesce(c.fin, c.inicio) >= now()`,
      [tenantId],
    );
    const mapa: Record<string, PublicadosBorradores> = {};
    for (const fila of porTipo)
      mapa[fila.tipo] = { publicados: fila.publicados, borradores: fila.borradores };
    return { porTipo: mapa, proximos: proximos[0].cantidad };
  }

  /** 12 meses continuos arrancando en el mes actual (Jujuy), con ceros. */
  async actividadesPorMes(trx: Trx, tenantId: string): Promise<ConteoActividadesPorMes[]> {
    return trx.query<ConteoActividadesPorMes>(
      `with meses as (
         select generate_series(
           date_trunc('month', (now() at time zone $2)),
           date_trunc('month', (now() at time zone $2)) + interval '11 months',
           interval '1 month'
         ) as mes_inicio
       )
       select to_char(m.mes_inicio, 'YYYY-MM') as mes,
              count(*) filter (where c.tipo = 'curso')::int as cursos,
              count(*) filter (where c.tipo = 'evento')::int as eventos
       from meses m
       left join contenidos c
         on c.tenant_id = $1
        and c.eliminado_en is null
        and c.publicado
        and c.tipo in ('curso', 'evento')
        and c.inicio is not null
        and date_trunc('month', c.inicio at time zone $2) = m.mes_inicio
       group by m.mes_inicio
       order by m.mes_inicio`,
      [tenantId, TZ_JUJUY],
    );
  }

  // -- usuarios (base usuario.leer): mismos datos que GET /v1/usuarios ------

  async usuariosPorEstadoValidacion(
    trx: Trx,
    tenantId: string,
  ): Promise<{ estado: string; cantidad: number }[]> {
    return trx.query<{ estado: string; cantidad: number }>(
      `select ui.estado_validacion as estado, count(*)::int as cantidad
       from public.usuario_institucion ui
       where ui.tenant_id = $1
       group by ui.estado_validacion`,
      [tenantId],
    );
  }

  async usuariosPorRol(trx: Trx, tenantId: string): Promise<{ rol: string; cantidad: number }[]> {
    return trx.query<{ rol: string; cantidad: number }>(
      `select m.rol, count(*)::int as cantidad
       from public.membresias m
       where m.tenant_id = $1 and m.eliminado_en is null
       group by m.rol
       order by m.rol`,
      [tenantId],
    );
  }

  // -- actividad (base auditoria.leer): solo escrituras de dominio ok -------

  /** 30 días continuos terminando hoy (Jujuy), con ceros. */
  async actividadPorDia(trx: Trx, tenantId: string): Promise<ConteoPorDia[]> {
    return trx.query<ConteoPorDia>(
      `with dias as (
         select generate_series(
           (now() at time zone $2)::date - 29,
           (now() at time zone $2)::date,
           interval '1 day'
         )::date as dia
       )
       select to_char(d.dia, 'YYYY-MM-DD') as dia,
              count(a.id)::int as cantidad
       from dias d
       left join auditoria a
         on a.tenant_id = $1
        and (a.ocurrido_en at time zone $2)::date = d.dia
        and ${SQL_DOMINIO_EXITOSO}
       group by d.dia
       order by d.dia`,
      [tenantId, TZ_JUJUY],
    );
  }

  /** Últimas 10 escrituras de dominio; sin diff, IP ni user agent. */
  async actividadReciente(trx: Trx, tenantId: string): Promise<ActividadReciente[]> {
    const filas = await trx.query<{
      id: string;
      ocurrido_en: string | Date;
      accion: string;
      recurso_tipo: string;
      recurso_id: string | null;
      actor_roles: string[] | null;
    }>(
      `select a.id, a.ocurrido_en, a.accion, a.recurso_tipo, a.recurso_id, a.actor_roles
       from auditoria a
       where a.tenant_id = $1 and ${SQL_DOMINIO_EXITOSO}
       order by a.ocurrido_en desc, a.id desc
       limit 10`,
      [tenantId],
    );
    return filas.map((f) => ({
      id: f.id,
      ocurridoEn:
        f.ocurrido_en instanceof Date ? f.ocurrido_en.toISOString() : String(f.ocurrido_en),
      accion: f.accion,
      recursoTipo: f.recurso_tipo,
      recursoId: f.recurso_id,
      actorRoles: f.actor_roles ?? [],
    }));
  }
}
