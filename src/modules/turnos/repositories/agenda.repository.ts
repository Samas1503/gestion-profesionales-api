import { Injectable } from '@nestjs/common';
import { Trx } from '../../../database/db-driver';
import { ErrorDeDominio } from '../../../common/errors/error-de-dominio';
import { BloqueoEntidad, FranjaEntidad } from '../entities/agenda.entity';
import { ErrorAgenda } from '../errores/error-agenda';

type FilaFranja = {
  dia_semana: number;
  hora_inicio_min: number;
  hora_fin_min: number;
  duracion_turno_minutos: number;
  vigencia_desde: string | Date | null;
  vigencia_hasta: string | Date | null;
};

type FilaBloqueo = {
  id: string;
  inicio: string | Date;
  fin: string | Date;
  motivo: string | null;
};

function iso(valor: string | Date): string {
  return valor instanceof Date ? valor.toISOString() : new Date(valor).toISOString();
}

function fecha(valor: string | Date | null): string | null {
  if (valor === null) return null;
  const texto = valor instanceof Date ? valor.toISOString() : String(valor);
  return texto.slice(0, 10);
}

function mapearFranja(f: FilaFranja): FranjaEntidad {
  return {
    diaSemana: f.dia_semana,
    horaInicioMin: f.hora_inicio_min,
    horaFinMin: f.hora_fin_min,
    duracionTurnoMinutos: f.duracion_turno_minutos,
    vigenciaDesde: fecha(f.vigencia_desde),
    vigenciaHasta: fecha(f.vigencia_hasta),
  };
}

function mapearBloqueo(f: FilaBloqueo): BloqueoEntidad {
  return { id: f.id, inicio: iso(f.inicio), fin: iso(f.fin), motivo: f.motivo };
}

function esViolacion(error: unknown, codigoPg: string, restriccion: string): boolean {
  const e = error as { code?: string; codigo?: string; constraint?: string; restriccion?: string };
  const codigo = e?.code ?? e?.codigo;
  const constraint = e?.constraint ?? e?.restriccion;
  return codigo === codigoPg && constraint === restriccion;
}

/** Horarios y bloqueos de agenda: siempre del profesional del contexto. */
@Injectable()
export class AgendaRepository {
  async horarios(trx: Trx, tenantId: string, profesionalId: string): Promise<FranjaEntidad[]> {
    const filas = await trx.query<FilaFranja>(
      `select dia_semana, hora_inicio_min, hora_fin_min, duracion_turno_minutos,
              vigencia_desde, vigencia_hasta
         from horarios
        where tenant_id = $1::uuid and profesional_id = $2::uuid
        order by dia_semana, hora_inicio_min`,
      [tenantId, profesionalId],
    );
    return filas.map(mapearFranja);
  }

  /**
   * PUT reemplaza el conjunto completo en la misma transacción (RN-2.9: los
   * turnos no se tocan; solo cambia la marca «fuera de horario» al listarlos).
   */
  async reemplazarHorarios(
    trx: Trx,
    tenantId: string,
    profesionalId: string,
    franjas: FranjaEntidad[],
  ): Promise<void> {
    await trx.query(
      'delete from horarios where tenant_id = $1::uuid and profesional_id = $2::uuid',
      [tenantId, profesionalId],
    );
    if (franjas.length === 0) return;
    const columnas =
      '(tenant_id, profesional_id, dia_semana, hora_inicio_min, hora_fin_min, duracion_turno_minutos, vigencia_desde, vigencia_hasta)';
    const valores: string[] = [];
    const params: unknown[] = [];
    for (const f of franjas) {
      const base = params.length;
      valores.push(
        `($${base + 1}::uuid, $${base + 2}::uuid, $${base + 3}, $${base + 4}, $${base + 5}, $${base + 6}, $${base + 7}::date, $${base + 8}::date)`,
      );
      params.push(
        tenantId,
        profesionalId,
        f.diaSemana,
        f.horaInicioMin,
        f.horaFinMin,
        f.duracionTurnoMinutos,
        f.vigenciaDesde,
        f.vigenciaHasta,
      );
    }
    try {
      await trx.query(`insert into horarios ${columnas} values ${valores.join(', ')}`, params);
    } catch (error) {
      // Doble red: el service ya valida el solape; la constraint cubre la carrera.
      if (esViolacion(error, '23P01', 'horarios_sin_solape')) {
        throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'Las franjas se solapan entre sí');
      }
      throw error;
    }
  }

  async bloqueos(
    trx: Trx,
    tenantId: string,
    profesionalId: string,
    f: { despuesInicio: string | null; despuesId: string | null; limite: number },
  ): Promise<BloqueoEntidad[]> {
    const params: unknown[] = [tenantId, profesionalId];
    let cursor = '';
    if (f.despuesInicio && f.despuesId) {
      params.push(f.despuesInicio, f.despuesId);
      cursor = ' and (b.inicio, b.id) > ($3::timestamptz, $4::uuid)';
    }
    params.push(f.limite);
    const filas = await trx.query<FilaBloqueo>(
      `select b.id, b.inicio, b.fin, b.motivo
         from bloqueos b
        where b.tenant_id = $1::uuid and b.profesional_id = $2::uuid${cursor}
        order by b.inicio, b.id
        limit $${params.length}`,
      params,
    );
    return filas.map(mapearBloqueo);
  }

  /**
   * HU-2.12: el trigger inserta la ocupación en la misma transacción; el
   * solape real lo decide la exclusión gist (carrera → INTERVALO_OCUPADO).
   */
  async crearBloqueo(
    trx: Trx,
    tenantId: string,
    profesionalId: string,
    e: { inicio: string; fin: string; motivo: string | null },
  ): Promise<BloqueoEntidad> {
    try {
      const filas = await trx.query<FilaBloqueo>(
        `insert into bloqueos (tenant_id, profesional_id, inicio, fin, motivo)
         values ($1::uuid, $2::uuid, $3::timestamptz, $4::timestamptz, $5)
         returning id, inicio, fin, motivo`,
        [tenantId, profesionalId, e.inicio, e.fin, e.motivo],
      );
      return mapearBloqueo(filas[0]);
    } catch (error) {
      if (esViolacion(error, '23P01', 'ocupaciones_sin_superposicion')) {
        throw new ErrorAgenda('INTERVALO_OCUPADO');
      }
      throw error;
    }
  }

  /** HU-2.13: borrado físico; el trigger libera la ocupación. */
  async borrarBloqueo(
    trx: Trx,
    tenantId: string,
    profesionalId: string,
    bloqueoId: string,
  ): Promise<BloqueoEntidad | null> {
    const filas = await trx.query<FilaBloqueo>(
      `delete from bloqueos
        where tenant_id = $1::uuid and profesional_id = $2::uuid and id = $3::uuid
        returning id, inicio, fin, motivo`,
      [tenantId, profesionalId, bloqueoId],
    );
    return filas[0] ? mapearBloqueo(filas[0]) : null;
  }

  /** ¿El intervalo toca una ocupación vigente del profesional? */
  async existeOcupacion(
    trx: Trx,
    tenantId: string,
    profesionalId: string,
    inicio: string,
    fin: string,
  ): Promise<boolean> {
    const filas = await trx.query<{ ocupado: boolean }>(
      `select exists (
         select 1
           from ocupaciones_agenda o
          where o.tenant_id = $1::uuid
            and o.profesional_id = $2::uuid
            and tstzrange(o.inicio, o.fin, '[)') && tstzrange($3::timestamptz, $4::timestamptz, '[)')
       ) as ocupado`,
      [tenantId, profesionalId, inicio, fin],
    );
    return filas[0].ocupado;
  }
}
