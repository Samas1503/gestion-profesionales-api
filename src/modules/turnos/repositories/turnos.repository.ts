import { Injectable } from '@nestjs/common';
import { Trx } from '../../../database/db-driver';
import {
  EstadoTurno,
  HuecoEntidad,
  PacienteProfesionalResumenEntidad,
  ProfesionalAgendaEntidad,
  TurnoAgendaEntidad,
} from '../entities/agenda.entity';
import { ErrorAgenda } from '../errores/error-agenda';

type FilaHueco = { inicio: string | Date; fin: string | Date };

type FilaTurno = {
  id: string;
  inicio: string | Date;
  fin: string | Date;
  estado: EstadoTurno;
  origen: string;
  profesional_id: string;
  tiene_telefono: boolean;
  paciente_id: string;
  paciente_nombre: string | null;
  paciente_documento_tipo: string;
  paciente_documento_numero: string;
  fuera_de_horario: boolean;
};

type FilaPacienteProfesional = {
  id: string;
  nombre_completo: string | null;
  documento_tipo: string;
  documento_numero: string;
  tiene_telefono: boolean;
  total_turnos: number;
  ultimo_turno_en: string | Date | null;
  proximo_turno_en: string | Date | null;
  orden: string;
};

function iso(valor: string | Date): string {
  return valor instanceof Date ? valor.toISOString() : new Date(valor).toISOString();
}

function isoNullable(valor: string | Date | null): string | null {
  return valor ? iso(valor) : null;
}

function mapearPacienteProfesional(f: FilaPacienteProfesional): PacienteProfesionalResumenEntidad {
  return {
    id: f.id,
    nombreCompleto: f.nombre_completo,
    documentoTipo: f.documento_tipo,
    documentoNumero: f.documento_numero,
    telefonoContactoCargado: f.tiene_telefono,
    totalTurnos: f.total_turnos,
    ultimoTurnoEn: isoNullable(f.ultimo_turno_en),
    proximoTurnoEn: isoNullable(f.proximo_turno_en),
    orden: f.orden,
  };
}

function mapearTurno(f: FilaTurno): TurnoAgendaEntidad {
  return {
    id: f.id,
    inicio: iso(f.inicio),
    fin: iso(f.fin),
    estado: f.estado,
    origen: f.origen,
    profesionalId: f.profesional_id,
    paciente: {
      id: f.paciente_id,
      nombreCompleto: f.paciente_nombre,
      documentoTipo: f.paciente_documento_tipo,
      documentoNumero: f.paciente_documento_numero,
    },
    telefonoContactoCargado: f.tiene_telefono,
    fueraDeHorario: f.fuera_de_horario,
  };
}

/** 23P01 con la constraint esperada: carrera real de solape de agenda. */
function esSolapeAgenda(error: unknown, restriccion: string): boolean {
  const e = error as { code?: string; codigo?: string; constraint?: string; restriccion?: string };
  const codigo = e?.code ?? e?.codigo;
  const constraint = e?.constraint ?? e?.restriccion;
  return codigo === '23P01' && constraint === restriccion;
}

const CONSULTA_TURNO = `
  select
    t.id, t.inicio, t.fin, t.estado, t.origen, t.profesional_id,
    (coalesce(t.telefono_contacto, pac.telefono) is not null) as tiene_telefono,
    pac.id as paciente_id,
    pac.nombre_completo as paciente_nombre,
    pac.documento_tipo as paciente_documento_tipo,
    pac.documento_numero as paciente_documento_numero,
    (not exists (
      select 1
      from horarios h
      where h.tenant_id = t.tenant_id
        and h.profesional_id = t.profesional_id
        and h.dia_semana = extract(isodow from (t.inicio at time zone z.zona))::smallint
        and (h.vigencia_desde is null or h.vigencia_desde <= (t.inicio at time zone z.zona)::date)
        and (h.vigencia_hasta is null or h.vigencia_hasta >= (t.inicio at time zone z.zona)::date)
        and (extract(epoch from (t.inicio at time zone z.zona)::time) / 60)::int >= h.hora_inicio_min
        and mod(
          (extract(epoch from (t.inicio at time zone z.zona)::time) / 60)::int - h.hora_inicio_min,
          h.duracion_turno_minutos
        ) = 0
        and ((extract(epoch from (t.inicio at time zone z.zona)::time) / 60)::int
             + h.duracion_turno_minutos) <= h.hora_fin_min
        and (t.fin - t.inicio) = h.duracion_turno_minutos * interval '1 minute'
    )) as fuera_de_horario
  from turnos t
  join pacientes pac on pac.tenant_id = t.tenant_id and pac.id = t.paciente_id
  cross join lateral (
    select zona_horaria as zona from public.tenants where id = t.tenant_id
  ) z`;

/**
 * Acceso a datos de la agenda. Las funciones tenant-local SECURITY DEFINER
 * se llaman sin calificar (el search_path ya apunta al schema del tenant);
 * las tablas de control plane siempre como public.<tabla> y helpers como
 * app.<funcion>. tenant_id va en el WHERE además de RLS.
 */
@Injectable()
export class TurnosRepository {
  /** Control plane: slug → tenant_id o null (vigente y provisionado). */
  async tenantIdPorSlug(trx: Trx, slug: string): Promise<string | null> {
    const filas = await trx.query<{ tenant_id_por_slug: string | null }>(
      'select app.tenant_id_por_slug($1) as tenant_id_por_slug',
      [slug],
    );
    return filas[0]?.tenant_id_por_slug ?? null;
  }

  /**
   * Zona IANA del tenant, "hoy" en esa zona, el instante actual y la fecha
   * tenant-local de un instante opcional (para las ventanas de RN-2.2).
   */
  async contextoTemporal(
    trx: Trx,
    tenantId: string,
    instanteIso?: string,
  ): Promise<{ zona: string; hoy: string; ahora: string; fechaInstante: string | null }> {
    const filas = await trx.query<{
      zona: string;
      hoy: string;
      ahora: string;
      fecha_instante: string | null;
    }>(
      `select t.zona_horaria as zona,
              (now() at time zone t.zona_horaria)::date::text as hoy,
              to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as ahora,
              case when $2::timestamptz is null then null
                   else ($2::timestamptz at time zone t.zona_horaria)::date::text end
                as fecha_instante
         from public.tenants t
        where t.id = $1::uuid`,
      [tenantId, instanteIso ?? null],
    );
    const f = filas[0];
    return { zona: f.zona, hoy: f.hoy, ahora: f.ahora, fechaInstante: f.fecha_instante };
  }

  /** HU-2.1: habilitados con al menos una franja vigente. */
  async profesionalesConAgenda(trx: Trx): Promise<ProfesionalAgendaEntidad[]> {
    const filas = await trx.query<{ id: string; nombre_completo: string }>(
      'select id, nombre_completo from profesionales_con_agenda()',
    );
    return filas.map((f) => ({ id: f.id, nombreCompleto: f.nombre_completo }));
  }

  /** El profesional está habilitado y tiene agenda (else 404 uniforme). */
  async profesionalConAgenda(
    trx: Trx,
    profesionalId: string,
  ): Promise<ProfesionalAgendaEntidad | null> {
    const filas = await trx.query<{ id: string; nombre_completo: string }>(
      'select id, nombre_completo from profesionales_con_agenda() where id = $1::uuid',
      [profesionalId],
    );
    const f = filas[0];
    return f ? { id: f.id, nombreCompleto: f.nombre_completo } : null;
  }

  /**
   * Huecos libres de la ventana. Fechas solas (YYYY-MM-DD) cubren el día
   * entero en la zona del tenant: `desde` desde su medianoche local y
   * `hasta` hasta la medianoche del día siguiente (exclusiva).
   */
  async disponibilidad(
    trx: Trx,
    tenantId: string,
    profesionalId: string,
    desde: string,
    hasta: string,
  ): Promise<HuecoEntidad[]> {
    const filas = await trx.query<FilaHueco>(
      `select inicio, fin
         from disponibilidad(
           $1::uuid,
           case when $2::text ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
                then ($2::date at time zone
                      (select zona_horaria from public.tenants where id = $4::uuid))
                else $2::timestamptz end,
           case when $3::text ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
                then (($3::date + 1) at time zone
                      (select zona_horaria from public.tenants where id = $4::uuid))
                else $3::timestamptz end
         )
        order by inicio`,
      [profesionalId, desde, hasta, tenantId],
    );
    return filas.map((f) => ({ inicio: iso(f.inicio), fin: iso(f.fin) }));
  }

  /** ¿El intervalo toca una ocupación (turno vigente o bloqueo)? */
  async existeOcupacion(
    trx: Trx,
    tenantId: string,
    profesionalId: string,
    inicio: string,
    fin: string,
    excluirTurnoId?: string,
  ): Promise<boolean> {
    const filas = await trx.query<{ ocupado: boolean }>(
      `select exists (
         select 1
           from ocupaciones_agenda o
          where o.tenant_id = $1::uuid
            and o.profesional_id = $2::uuid
            and tstzrange(o.inicio, o.fin, '[)') && tstzrange($3::timestamptz, $4::timestamptz, '[)')
            and ($5::uuid is null or o.turno_id is distinct from $5::uuid)
       ) as ocupado`,
      [tenantId, profesionalId, inicio, fin, excluirTurnoId ?? null],
    );
    return filas[0].ocupado;
  }

  /** RN-2.8: turnos futuros no cancelados del documento (portal/definidor). */
  async turnosActivosDeDocumento(
    trx: Trx,
    documentoTipo: string,
    documentoNumero: string,
  ): Promise<number> {
    const filas = await trx.query<{ n: number }>(
      'select count(*)::int as n from turnos_de_documento($1, $2)',
      [documentoTipo, documentoNumero],
    );
    return filas[0].n;
  }

  /** Config agenda.maxTurnosActivosPorDocumento; default 2 (RN-2.8). */
  async topeTurnosPorDocumento(trx: Trx): Promise<number> {
    const filas = await trx.query<{ tope: number | null }>(
      `select (datos #>> '{agenda,maxTurnosActivosPorDocumento}')::int as tope
         from configuracion
        where tenant_id = (select app.current_tenant_id())
        limit 1`,
    );
    return filas[0]?.tope ?? 2;
  }

  /**
   * HU-2.3/RN-2.3/2.5/2.13: upsert de paciente + turno + recordatorios en la
   * transacción. La exclusión gist convierte la carrera en 409.
   */
  async reservarTurno(
    trx: Trx,
    e: {
      profesionalId: string;
      documentoTipo: string;
      documentoNumero: string;
      nombreCompleto: string | null;
      telefono: string | null;
      inicio: string;
      fin: string;
      origen: string;
      recordatorio24hEn: string | null;
      recordatorio2hEn: string | null;
    },
  ): Promise<string> {
    try {
      const filas = await trx.query<{ reservar_turno: string }>(
        `select reservar_turno(
           $1::uuid, $2, $3, $4, $5,
           $6::timestamptz, $7::timestamptz, $8,
           $9::timestamptz, $10::timestamptz
         ) as reservar_turno`,
        [
          e.profesionalId,
          e.documentoTipo,
          e.documentoNumero,
          e.nombreCompleto,
          e.telefono,
          e.inicio,
          e.fin,
          e.origen,
          e.recordatorio24hEn,
          e.recordatorio2hEn,
        ],
      );
      return filas[0].reservar_turno;
    } catch (error) {
      if (esSolapeAgenda(error, 'ocupaciones_sin_superposicion')) {
        throw new ErrorAgenda('TURNO_SUPERPUESTO');
      }
      throw error;
    }
  }

  /** Agenda de turnos con paciente mínimo y la marca RN-2.11. */
  async turnos(
    trx: Trx,
    tenantId: string,
    f: {
      profesionalId?: string | null;
      pacienteId?: string | null;
      estado?: string | null;
      desde?: string | null;
      hasta?: string | null;
      despuesInicio?: string | null;
      despuesId?: string | null;
      limite: number;
    },
  ): Promise<TurnoAgendaEntidad[]> {
    const condiciones = ['t.tenant_id = $1::uuid', 't.eliminado_en is null'];
    const params: unknown[] = [tenantId];
    const param = (valor: unknown): string => {
      params.push(valor);
      return `$${params.length}`;
    };
    if (f.profesionalId) condiciones.push(`t.profesional_id = ${param(f.profesionalId)}::uuid`);
    if (f.pacienteId) condiciones.push(`t.paciente_id = ${param(f.pacienteId)}::uuid`);
    if (f.estado) condiciones.push(`t.estado = ${param(f.estado)}`);
    if (f.desde && f.hasta)
      condiciones.push(
        `tstzrange(t.inicio, t.fin, '[)') && tstzrange(${param(f.desde)}::timestamptz, ${param(f.hasta)}::timestamptz, '[)')`,
      );
    else if (f.desde) condiciones.push(`t.fin > ${param(f.desde)}::timestamptz`);
    else if (f.hasta) condiciones.push(`t.inicio < ${param(f.hasta)}::timestamptz`);
    if (f.despuesInicio && f.despuesId)
      condiciones.push(
        `(t.inicio, t.id) > (${param(f.despuesInicio)}::timestamptz, ${param(f.despuesId)}::uuid)`,
      );
    params.push(f.limite);
    const filas = await trx.query<FilaTurno>(
      `${CONSULTA_TURNO}
        where ${condiciones.join(' and ')}
        order by t.inicio, t.id
        limit $${params.length}`,
      params,
    );
    return filas.map(mapearTurno);
  }

  /** Detalle de un turno propio (profesional) o del tenant (presidencia/secretaria). */
  async turnoPorId(
    trx: Trx,
    tenantId: string,
    turnoId: string,
    profesionalId?: string | null,
  ): Promise<TurnoAgendaEntidad | null> {
    const params: unknown[] = [tenantId, turnoId];
    let filtroProfesional = '';
    if (profesionalId) {
      params.push(profesionalId);
      filtroProfesional = ' and t.profesional_id = $3::uuid';
    }
    const filas = await trx.query<FilaTurno>(
      `${CONSULTA_TURNO}
        where t.tenant_id = $1::uuid and t.id = $2::uuid and t.eliminado_en is null${filtroProfesional}`,
      params,
    );
    return filas[0] ? mapearTurno(filas[0]) : null;
  }

  /** ¿El documento identifica a un paciente ya visible por turnos con este profesional? */
  async pacienteConTurnosProfesional(
    trx: Trx,
    tenantId: string,
    e: {
      profesionalId: string;
      documentoTipo: string;
      documentoNumero: string;
    },
  ): Promise<boolean> {
    const filas = await trx.query<{ existe: boolean }>(
      `select exists (
         select 1
           from pacientes p
          where p.tenant_id = $1::uuid
            and p.documento_tipo = $2
            and p.documento_numero = $3
            and p.eliminado_en is null
            and exists (
              select 1
                from turnos t
               where t.tenant_id = p.tenant_id
                 and t.paciente_id = p.id
                 and t.profesional_id = $4::uuid
                 and t.eliminado_en is null
            )
       ) as existe`,
      [tenantId, e.documentoTipo, e.documentoNumero, e.profesionalId],
    );
    return filas[0].existe;
  }

  /**
   * Pacientes que ya tienen al menos un turno con el profesional, agregados en
   * una sola consulta. La búsqueda replica la normalización de acentos usada en
   * los listados administrativos; el cursor es keyset sobre (orden, id).
   */
  async pacientesProfesional(
    trx: Trx,
    tenantId: string,
    f: {
      profesionalId: string;
      q?: string | null;
      despuesOrden?: string | null;
      despuesId?: string | null;
      limite: number;
    },
  ): Promise<PacienteProfesionalResumenEntidad[]> {
    const acentos = 'ÁÉÍÓÚÜÑáéíóúüñ';
    const sinAcentos = 'AEIOUUNaeiouun';
    const params: unknown[] = [tenantId, f.profesionalId];
    const param = (valor: unknown): string => {
      params.push(valor);
      return `$${params.length}`;
    };
    const condiciones: string[] = [];
    const q = f.q?.trim();
    if (q) {
      const partes = [
        `position(lower(translate(${param(q)}, '${acentos}', '${sinAcentos}')) in lower(translate(coalesce(o.nombre_completo, ''), '${acentos}', '${sinAcentos}'))) > 0`,
      ];
      const qDocumento = q.replace(/[.\s]/g, '');
      if (qDocumento)
        partes.push(
          `position(lower(translate(${param(qDocumento)}, '${acentos}', '${sinAcentos}')) in lower(translate(o.documento_numero, '${acentos}', '${sinAcentos}'))) > 0`,
        );
      condiciones.push(`(${partes.join(' or ')})`);
    }
    if (f.despuesOrden && f.despuesId) {
      condiciones.push(
        `(o.orden, o.id) > (${param(f.despuesOrden)}::text, ${param(f.despuesId)}::uuid)`,
      );
    }
    params.push(f.limite);
    const filas = await trx.query<FilaPacienteProfesional>(
      `with agregados as (
         select
           p.id,
           p.nombre_completo,
           p.documento_tipo,
           p.documento_numero,
           (
             p.telefono is not null
             or exists (
               select 1
                 from turnos tc
                where tc.tenant_id = p.tenant_id
                  and tc.paciente_id = p.id
                  and tc.profesional_id = $2::uuid
                  and tc.eliminado_en is null
                  and tc.telefono_contacto is not null
             )
           ) as tiene_telefono,
           count(t.id)::int as total_turnos,
           max(t.inicio) filter (
             where t.inicio <= now() and t.estado in ('nuevo', 'reservado', 'confirmado')
           ) as ultimo_turno_en,
           min(t.inicio) filter (
             where t.inicio >= now() and t.estado in ('nuevo', 'reservado', 'confirmado')
           ) as proximo_turno_en
           from pacientes p
           join turnos t
             on t.tenant_id = p.tenant_id
            and t.paciente_id = p.id
            and t.profesional_id = $2::uuid
            and t.eliminado_en is null
          where p.tenant_id = $1::uuid
            and p.eliminado_en is null
          group by p.id, p.nombre_completo, p.documento_tipo, p.documento_numero, p.telefono
       ), ordenados as (
         select
           agregados.*,
           lower(translate(
             coalesce(agregados.nombre_completo, agregados.documento_tipo || ' ' || agregados.documento_numero),
             '${acentos}',
             '${sinAcentos}'
           )) as orden
           from agregados
       )
       select
         o.id,
         o.nombre_completo,
         o.documento_tipo,
         o.documento_numero,
         o.tiene_telefono,
         o.total_turnos,
         o.ultimo_turno_en,
         o.proximo_turno_en,
         o.orden
         from ordenados o
        ${condiciones.length ? `where ${condiciones.join(' and ')}` : ''}
        order by o.orden, o.id
        limit $${params.length}`,
      params,
    );
    return filas.map(mapearPacienteProfesional);
  }

  async cancelarTurno(trx: Trx, turnoId: string): Promise<boolean> {
    const filas = await trx.query<{ cancelar_turno: boolean }>(
      'select cancelar_turno($1::uuid) as cancelar_turno',
      [turnoId],
    );
    return filas[0].cancelar_turno;
  }

  async confirmarTurno(trx: Trx, turnoId: string): Promise<boolean> {
    const filas = await trx.query<{ confirmar_turno: boolean }>(
      'select confirmar_turno($1::uuid) as confirmar_turno',
      [turnoId],
    );
    return filas[0].confirmar_turno;
  }

  async reprogramarTurno(
    trx: Trx,
    e: {
      turnoId: string;
      inicio: string;
      fin: string;
      recordatorio24hEn: string | null;
      recordatorio2hEn: string | null;
    },
  ): Promise<boolean> {
    try {
      const filas = await trx.query<{ reprogramar_turno: boolean }>(
        'select reprogramar_turno($1::uuid, $2::timestamptz, $3::timestamptz, $4::timestamptz, $5::timestamptz) as reprogramar_turno',
        [e.turnoId, e.inicio, e.fin, e.recordatorio24hEn, e.recordatorio2hEn],
      );
      return filas[0].reprogramar_turno;
    } catch (error) {
      if (esSolapeAgenda(error, 'ocupaciones_sin_superposicion')) {
        throw new ErrorAgenda('TURNO_SUPERPUESTO');
      }
      throw error;
    }
  }
}
