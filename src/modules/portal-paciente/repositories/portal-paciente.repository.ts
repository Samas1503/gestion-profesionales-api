import { Injectable } from '@nestjs/common';
import { Trx } from '../../../database/db-driver';
import {
  AccionTurnoEntidad,
  HuecoDisponible,
  TurnoDocumentoEntidad,
  TurnoPacienteEntidad,
} from '../entities/portal-paciente.entity';

type FilaTurnoDocumento = {
  id: string;
  inicio: string | Date;
  fin: string | Date;
  estado: string;
  profesional_id: string;
  profesional_nombre: string;
};

type FilaTurnoPorId = {
  id: string;
  profesional_id: string;
  inicio: string | Date;
  fin: string | Date;
  estado: string;
};

type FilaAccion = {
  accion: 'confirmar' | 'reprogramar';
  turno_id: string;
  usado_en: string | Date | null;
  expira_en: string | Date;
  turno_estado: string;
  profesional_id: string;
  turno_inicio: string | Date;
  turno_fin: string | Date;
};

function iso(valor: string | Date): string {
  return valor instanceof Date ? valor.toISOString() : new Date(valor).toISOString();
}

function mapearTurnoPaciente(f: FilaTurnoDocumento): TurnoPacienteEntidad {
  return {
    id: f.id,
    inicio: iso(f.inicio),
    fin: iso(f.fin),
    estado: f.estado,
    profesionalId: f.profesional_id,
    profesionalNombre: f.profesional_nombre,
  };
}

function mapearTurnoDocumento(f: FilaTurnoPorId): TurnoDocumentoEntidad {
  return {
    id: f.id,
    profesionalId: f.profesional_id,
    inicio: iso(f.inicio),
    fin: iso(f.fin),
    estado: f.estado,
  };
}

/**
 * SQL del portal del paciente (etapa 2). Reglas:
 * - Tablas tenant sin calificar; funciones de dominio tenant-local sin
 *   calificar (el search_path transaccional ya apunta al schema del tenant).
 * - Control plane solo como public.tenants / app.*.
 * - Las lecturas de acciones_turno y turnos por id solo pueden correr en una
 *   transacción con rol 'sistema' (TransactionRunner.runSistema): el contexto
 *   público no tiene rol y la política RESTRICTIVE las bloquea. La autorización
 *   de ese camino es el propio token de acción de 256 bits.
 */
@Injectable()
export class PortalPacienteRepository {
  /** Slug → tenant en control plane; null si no existe o no resuelve. */
  async tenantIdPorSlug(trx: Trx, slug: string): Promise<string | null> {
    const filas = await trx.query<{ tenant_id_por_slug: string | null }>(
      'select app.tenant_id_por_slug($1) as tenant_id_por_slug',
      [slug],
    );
    return filas[0]?.tenant_id_por_slug ?? null;
  }

  /** Zona horaria IANA del tenant (control plane); la usa el SSE para agrupar por fecha. */
  async zonaHorariaTenant(trx: Trx, tenantId: string): Promise<string | null> {
    const filas = await trx.query<{ zona_horaria: string | null }>(
      'select zona_horaria from public.tenants where id = $1',
      [tenantId],
    );
    return filas[0]?.zona_horaria ?? null;
  }

  /**
   * Crea el código OTP (hash) e invalida los previos del documento. Devuelve
   * el teléfono del turno más reciente del documento o null si no hay:
   * el service no revela esa diferencia en la respuesta.
   */
  async crearOtp(
    trx: Trx,
    e: {
      documentoTipo: string;
      documentoNumero: string;
      codigoHash: string;
      expiraEn: Date;
    },
  ): Promise<string | null> {
    const filas = await trx.query<{ telefono: string | null }>(
      'select * from crear_otp_paciente($1, $2, $3, $4)',
      [e.documentoTipo, e.documentoNumero, e.codigoHash, e.expiraEn.toISOString()],
    );
    return filas[0]?.telefono ?? null;
  }

  /** Encola el envío del OTP; el worker de notificaciones (otro frente) lo despacha. */
  async encolarNotificacion(
    trx: Trx,
    e: { canal: string; plantilla: string; destino: string; payload: Record<string, unknown> },
  ): Promise<string> {
    const filas = await trx.query<{ encolar_notificacion: string }>(
      'select encolar_notificacion(null, $1, $2, $3, $4::jsonb, now()) as encolar_notificacion',
      [e.canal, e.plantilla, e.destino, JSON.stringify(e.payload)],
    );
    return filas[0].encolar_notificacion;
  }

  /** Verificación atómica hash + intentos + vencimiento + un solo uso. */
  async validarOtp(
    trx: Trx,
    e: { documentoTipo: string; documentoNumero: string; codigoHash: string; maxIntentos: number },
  ): Promise<boolean> {
    const filas = await trx.query<{ ok: boolean }>(
      'select validar_otp_paciente($1, $2, $3, $4) as ok',
      [e.documentoTipo, e.documentoNumero, e.codigoHash, e.maxIntentos],
    );
    return filas[0]?.ok === true;
  }

  /** Turnos futuros no cancelados del documento (HU-2.16). */
  async turnosDeDocumento(
    trx: Trx,
    documentoTipo: string,
    documentoNumero: string,
  ): Promise<TurnoPacienteEntidad[]> {
    const filas = await trx.query<FilaTurnoDocumento>('select * from turnos_de_documento($1, $2)', [
      documentoTipo,
      documentoNumero,
    ]);
    return filas.map(mapearTurnoPaciente);
  }

  /** Pertenencia documental del turno, sin filtrar estado (incluye cancelados). */
  async turnoDeDocumentoPorId(
    trx: Trx,
    turnoId: string,
    documentoTipo: string,
    documentoNumero: string,
  ): Promise<TurnoDocumentoEntidad | null> {
    const filas = await trx.query<FilaTurnoPorId>(
      'select * from turno_de_documento_por_id($1, $2, $3)',
      [turnoId, documentoTipo, documentoNumero],
    );
    return filas[0] ? mapearTurnoDocumento(filas[0]) : null;
  }

  /** Cancela si la transición es válida; false si el turno ya no la admite. */
  async cancelarTurno(trx: Trx, turnoId: string): Promise<boolean> {
    const filas = await trx.query<{ ok: boolean }>('select cancelar_turno($1) as ok', [turnoId]);
    return filas[0]?.ok === true;
  }

  /** Confirma si la transición es válida; false si no aplica. */
  async confirmarTurno(trx: Trx, turnoId: string): Promise<boolean> {
    const filas = await trx.query<{ ok: boolean }>('select confirmar_turno($1) as ok', [turnoId]);
    return filas[0]?.ok === true;
  }

  /**
   * Reprograma el turno en la misma transacción; el trigger sincroniza la
   * ocupación y la exclusión gist produce 23P01 ante carrera (el service lo
   * traduce a TURNO_SUPERPUESTO). False si la transición no aplica.
   */
  async reprogramarTurno(
    trx: Trx,
    e: {
      turnoId: string;
      inicio: Date;
      fin: Date;
      recordatorio24hEn: Date | null;
      recordatorio2hEn: Date | null;
    },
  ): Promise<boolean> {
    const filas = await trx.query<{ ok: boolean }>(
      'select reprogramar_turno($1, $2, $3, $4, $5) as ok',
      [
        e.turnoId,
        e.inicio.toISOString(),
        e.fin.toISOString(),
        e.recordatorio24hEn ? e.recordatorio24hEn.toISOString() : null,
        e.recordatorio2hEn ? e.recordatorio2hEn.toISOString() : null,
      ],
    );
    return filas[0]?.ok === true;
  }

  /** Huecos libres calculados dentro de la ventana pedida. */
  async disponibilidad(
    trx: Trx,
    profesionalId: string,
    desde: Date,
    hasta: Date,
  ): Promise<HuecoDisponible[]> {
    const filas = await trx.query<{ inicio: string | Date; fin: string | Date }>(
      'select * from disponibilidad($1, $2, $3)',
      [profesionalId, desde.toISOString(), hasta.toISOString()],
    );
    return filas.map((f) => ({ inicio: iso(f.inicio), fin: iso(f.fin) }));
  }

  /**
   * ¿Hay una ocupación (turno o bloqueo) solapada con el intervalo? La tabla
   * tiene SELECT abierto dentro del tenant porque no contiene datos personales
   * (es la fuente de la disponibilidad pública).
   */
  async existeOcupacionSolapada(
    trx: Trx,
    profesionalId: string,
    inicio: Date,
    fin: Date,
  ): Promise<boolean> {
    const filas = await trx.query<{ existe: boolean }>(
      `select exists(
         select 1 from ocupaciones_agenda o
         where o.profesional_id = $1
           and tstzrange(o.inicio, o.fin, '[)') && tstzrange($2::timestamptz, $3::timestamptz, '[)')
       ) as existe`,
      [profesionalId, inicio.toISOString(), fin.toISOString()],
    );
    return filas[0]?.existe === true;
  }

  /** Profesionales habilitados con franja vigente (HU-2.1; validación 404 del SSE). */
  async profesionalesConAgenda(trx: Trx): Promise<{ id: string; nombreCompleto: string }[]> {
    const filas = await trx.query<{ id: string; nombre_completo: string }>(
      'select * from profesionales_con_agenda()',
    );
    return filas.map((f) => ({ id: f.id, nombreCompleto: f.nombre_completo }));
  }

  /**
   * Resuelve una fila de acciones_turno por hash de token, con el estado actual
   * del turno. SOLO en transacción sistema: la política RESTRICTIVE de
   * acciones_turno exige rol sistema o profesional dueño.
   */
  async accionPorTokenHash(trx: Trx, tokenHash: string): Promise<AccionTurnoEntidad | null> {
    const filas = await trx.query<FilaAccion>(
      `select a.accion, a.turno_id, a.usado_en, a.expira_en,
              t.estado as turno_estado, t.profesional_id, t.inicio as turno_inicio, t.fin as turno_fin
         from acciones_turno a
         join turnos t on t.tenant_id = a.tenant_id and t.id = a.turno_id and t.eliminado_en is null
        where a.token_hash = $1
        limit 1`,
      [tokenHash],
    );
    const f = filas[0];
    if (!f) return null;
    return {
      accion: f.accion,
      turnoId: f.turno_id,
      usadoEn: f.usado_en ? iso(f.usado_en) : null,
      expiraEn: iso(f.expira_en),
      turnoEstado: f.turno_estado,
      profesionalId: f.profesional_id,
      turnoInicio: iso(f.turno_inicio),
      turnoFin: iso(f.turno_fin),
    };
  }

  /** Estado actual mínimo del turno. SOLO en transacción sistema (política RESTRICTIVE). */
  async turnoPorIdSistema(trx: Trx, turnoId: string): Promise<TurnoDocumentoEntidad | null> {
    const filas = await trx.query<FilaTurnoPorId>(
      `select id, profesional_id, inicio, fin, estado
         from turnos
        where id = $1 and eliminado_en is null`,
      [turnoId],
    );
    return filas[0] ? mapearTurnoDocumento(filas[0]) : null;
  }

  /** Consume el token de un solo uso atómicamente (usado_en + vigencia). */
  async consumirAccionTurno(trx: Trx, tokenHash: string): Promise<boolean> {
    const filas = await trx.query<{ ok: boolean }>('select consumir_accion_turno($1) as ok', [
      tokenHash,
    ]);
    return filas[0]?.ok === true;
  }
}
