import { Inject, Injectable } from '@nestjs/common';
import { DB_DRIVER, DbDriver, Trx } from '../../../database/db-driver';
import {
  AccionResuelta,
  ConversacionChatbot,
  EstadoNotificacion,
  HuecoDisponible,
  NotificacionEntidad,
  NotificacionVencida,
  ProfesionalConAgenda,
  TenantActivo,
  TurnoDeTelefono,
} from '../entities/notificacion.entity';

type FilaNotificacion = {
  id: string;
  turno_id: string | null;
  canal: string;
  plantilla: string;
  programada_para: string | Date;
  estado: EstadoNotificacion;
  intentos: number;
  enviada_en: string | Date | null;
  ultimo_error_codigo: string | null;
};

type FilaVencida = {
  id: string;
  plantilla: string;
  destino: string | null;
  payload: Record<string, unknown> | null;
  turno_id: string | null;
  turno_inicio: string | Date | null;
  turno_fin: string | Date | null;
  profesional_nombre: string | null;
  intentos: number;
};

function iso(valor: string | Date | null): string | null {
  if (valor === null) return null;
  return valor instanceof Date ? valor.toISOString() : new Date(valor).toISOString();
}

function mapearNotificacion(f: FilaNotificacion): NotificacionEntidad {
  return {
    id: f.id,
    turnoId: f.turno_id,
    canal: f.canal as NotificacionEntidad['canal'],
    plantilla: f.plantilla,
    programadaPara: iso(f.programada_para) as string,
    estado: f.estado,
    intentos: f.intentos,
    enviadaEn: iso(f.enviada_en),
    ultimoErrorCodigo: f.ultimo_error_codigo,
  };
}

@Injectable()
export class NotificacionesRepository {
  constructor(@Inject(DB_DRIVER) private readonly driver: DbDriver) {}

  // ── Control plane: siempre calificado public.* ────────────────────────────

  async tenantIdPorSlug(trx: Trx, slug: string): Promise<string | null> {
    const filas = await trx.query<{ tenant_id_por_slug: string | null }>(
      'select app.tenant_id_por_slug($1)',
      [slug],
    );
    return filas[0]?.tenant_id_por_slug ?? null;
  }

  /**
   * Tenants operativos para el barrido del worker (RN-2.15). Va por el driver
   * administrador: la enumeración de tenants es control plane (ADR 0020, igual
   * que el provisionamiento) y `public.tenants` tiene RLS que deja a
   * `app_user` sin ver ninguna fila sin tenant en contexto — dentro de
   * `runSinTenant` la lista siempre saldría vacía.
   */
  async tenantsActivos(): Promise<TenantActivo[]> {
    // Control plane como app_user: la enumeración la hace la función SECURITY
    // DEFINER app.listar_tenants_activos ( FORCE RLS sobre public.tenants ),
    // así la API no necesita la conexión directa de operación.
    return this.driver.transaccion(
      { tenantId: null, userId: null, roles: [], profesionalId: null },
      async (trx) => {
        const filas = await trx.query<{ id: string; slug: string; zona_horaria: string }>(
          'select id, slug, zona_horaria from app.listar_tenants_activos()',
        );
        return filas.map((f) => ({ id: f.id, slug: f.slug, zonaHoraria: f.zona_horaria }));
      },
    );
  }

  async zonaHorariaTenant(trx: Trx, tenantId: string): Promise<string | null> {
    const filas = await trx.query<{ zona_horaria: string }>(
      'select zona_horaria from public.tenants where id = $1',
      [tenantId],
    );
    return filas[0]?.zona_horaria ?? null;
  }

  // ── Cola de notificaciones (schema tenant, sin calificar) ─────────────────

  async vencidas(trx: Trx, limite: number): Promise<NotificacionVencida[]> {
    const filas = await trx.query<FilaVencida>('select * from notificaciones_vencidas($1)', [
      limite,
    ]);
    return filas.map((f) => ({
      id: f.id,
      plantilla: f.plantilla,
      destino: f.destino,
      payload: f.payload ?? {},
      turnoId: f.turno_id,
      turnoInicio: iso(f.turno_inicio),
      turnoFin: iso(f.turno_fin),
      profesionalNombre: f.profesional_nombre,
      intentos: f.intentos,
    }));
  }

  async resolverEnvio(
    trx: Trx,
    e: { id: string; exito: boolean; errorCodigo: string | null; reprogramarPara: Date | null },
  ): Promise<boolean> {
    const filas = await trx.query<{ resolver_envio_notificacion: boolean }>(
      'select resolver_envio_notificacion($1,$2,$3,$4) as resolver_envio_notificacion',
      [e.id, e.exito, e.errorCodigo, e.reprogramarPara],
    );
    return filas[0]?.resolver_envio_notificacion ?? false;
  }

  async encolar(
    trx: Trx,
    e: {
      turnoId: string | null;
      canal: 'whatsapp' | 'email';
      plantilla: string;
      destino: string | null;
      payload: Record<string, unknown>;
      programadaPara?: Date | null;
    },
  ): Promise<string> {
    const filas = await trx.query<{ encolar_notificacion: string }>(
      'select encolar_notificacion($1,$2,$3,$4,$5::jsonb,$6) as encolar_notificacion',
      [
        e.turnoId,
        e.canal,
        e.plantilla,
        e.destino,
        JSON.stringify(e.payload),
        e.programadaPara ?? null,
      ],
    );
    return filas[0].encolar_notificacion;
  }

  // ── Listado del profesional (RLS limita a turnos propios) ─────────────────

  async listarPropias(
    trx: Trx,
    e: {
      estado?: string;
      desde?: string;
      hasta?: string;
      limite: number;
      cursor: { k: string; id: string } | null;
    },
  ): Promise<NotificacionEntidad[]> {
    const filas = await trx.query<FilaNotificacion>(
      `select id, turno_id, canal, plantilla, programada_para, estado, intentos,
              enviada_en, ultimo_error_codigo
         from notificaciones
        where ($1::text is null or estado = $1)
          and ($2::timestamptz is null or programada_para >= $2::timestamptz)
          and ($3::timestamptz is null or programada_para <= $3::timestamptz)
          and (
            $4::timestamptz is null
            or (programada_para, id) < ($4::timestamptz, $5::uuid)
          )
        order by programada_para desc, id desc
        limit $6`,
      [
        e.estado ?? null,
        e.desde ?? null,
        e.hasta ?? null,
        e.cursor?.k ?? null,
        e.cursor?.id ?? null,
        e.limite,
      ],
    );
    return filas.map(mapearNotificacion);
  }

  // ── Tokens de acción (acciones_turno) ─────────────────────────────────────

  async crearAccionTurno(
    trx: Trx,
    e: {
      turnoId: string;
      notificacionId: string;
      accion: 'confirmar' | 'reprogramar';
      tokenHash: string;
      expiraEn: Date;
    },
  ): Promise<void> {
    await trx.query(
      `insert into acciones_turno(tenant_id, turno_id, notificacion_id, accion, token_hash, expira_en)
       values ((select app.current_tenant_id()), $1, $2, $3, $4, $5)`,
      [e.turnoId, e.notificacionId, e.accion, e.tokenHash, e.expiraEn],
    );
  }

  async resolverAccion(trx: Trx, tokenHash: string): Promise<AccionResuelta | null> {
    const filas = await trx.query<{
      turno_id: string;
      accion: 'confirmar' | 'reprogramar';
      notificacion_id: string | null;
    }>('select * from resolver_accion_turno($1)', [tokenHash]);
    const f = filas[0];
    if (!f) return null;
    return { turnoId: f.turno_id, accion: f.accion, notificacionId: f.notificacion_id };
  }

  async consumirAccion(trx: Trx, tokenHash: string): Promise<boolean> {
    const filas = await trx.query<{ consumir_accion_turno: boolean }>(
      'select consumir_accion_turno($1) as consumir_accion_turno',
      [tokenHash],
    );
    return filas[0]?.consumir_accion_turno ?? false;
  }

  // ── Idempotencia del proveedor ────────────────────────────────────────────

  /** true si el evento es nuevo; false si ya se había recibido (RN-2.17). */
  async registrarEventoWebhook(trx: Trx, proveedor: string, eventoId: string): Promise<boolean> {
    const filas = await trx.query<{ evento_id: string }>(
      `insert into webhook_eventos(tenant_id, proveedor, evento_id)
       values ((select app.current_tenant_id()), $1, $2)
       on conflict do nothing
       returning evento_id`,
      [proveedor, eventoId],
    );
    return filas.length > 0;
  }

  // ── Dominio de turnos vía funciones SECURITY DEFINER ──────────────────────

  async confirmarTurno(trx: Trx, turnoId: string): Promise<boolean> {
    const filas = await trx.query<{ confirmar_turno: boolean }>(
      'select confirmar_turno($1) as confirmar_turno',
      [turnoId],
    );
    return filas[0]?.confirmar_turno ?? false;
  }

  async cancelarTurno(trx: Trx, turnoId: string): Promise<boolean> {
    const filas = await trx.query<{ cancelar_turno: boolean }>(
      'select cancelar_turno($1) as cancelar_turno',
      [turnoId],
    );
    return filas[0]?.cancelar_turno ?? false;
  }

  async reprogramarTurno(
    trx: Trx,
    e: {
      turnoId: string;
      inicio: string;
      fin: string;
      recordatorio24hEn: Date | null;
      recordatorio2hEn: Date | null;
    },
  ): Promise<boolean> {
    const filas = await trx.query<{ reprogramar_turno: boolean }>(
      'select reprogramar_turno($1,$2,$3,$4,$5) as reprogramar_turno',
      [e.turnoId, e.inicio, e.fin, e.recordatorio24hEn, e.recordatorio2hEn],
    );
    return filas[0]?.reprogramar_turno ?? false;
  }

  async reservarTurno(
    trx: Trx,
    e: {
      profesionalId: string;
      documentoTipo: string;
      documentoNumero: string;
      nombreCompleto: string | null;
      telefono: string;
      inicio: string;
      fin: string;
      origen: 'web' | 'whatsapp';
      recordatorio24hEn: Date | null;
      recordatorio2hEn: Date | null;
    },
  ): Promise<string> {
    const filas = await trx.query<{ reservar_turno: string }>(
      'select reservar_turno($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) as reservar_turno',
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
  }

  async disponibilidad(
    trx: Trx,
    profesionalId: string,
    desde: Date,
    hasta: Date,
  ): Promise<HuecoDisponible[]> {
    const filas = await trx.query<{ inicio: string | Date; fin: string | Date }>(
      'select * from disponibilidad($1,$2,$3)',
      [profesionalId, desde, hasta],
    );
    return filas.map((f) => ({ inicio: iso(f.inicio) as string, fin: iso(f.fin) as string }));
  }

  async profesionalesConAgenda(trx: Trx): Promise<ProfesionalConAgenda[]> {
    const filas = await trx.query<{ id: string; nombre_completo: string }>(
      'select * from profesionales_con_agenda()',
    );
    return filas.map((f) => ({ id: f.id, nombreCompleto: f.nombre_completo }));
  }

  async turnosDeTelefono(trx: Trx, telefono: string): Promise<TurnoDeTelefono[]> {
    const filas = await trx.query<{
      id: string;
      inicio: string | Date;
      fin: string | Date;
      estado: string;
      profesional_id: string;
      profesional_nombre: string;
      documento_tipo: string;
      documento_numero: string;
    }>('select * from turnos_de_telefono($1)', [telefono]);
    return filas.map((f) => ({
      id: f.id,
      inicio: iso(f.inicio) as string,
      fin: iso(f.fin) as string,
      estado: f.estado,
      profesionalId: f.profesional_id,
      profesionalNombre: f.profesional_nombre,
      documentoTipo: f.documento_tipo,
      documentoNumero: f.documento_numero,
    }));
  }

  async turnosDeDocumento(
    trx: Trx,
    documentoTipo: string,
    documentoNumero: string,
  ): Promise<TurnoDeTelefono[]> {
    const filas = await trx.query<{
      id: string;
      inicio: string | Date;
      fin: string | Date;
      estado: string;
      profesional_id: string;
      profesional_nombre: string;
    }>('select * from turnos_de_documento($1,$2)', [documentoTipo, documentoNumero]);
    return filas.map((f) => ({
      id: f.id,
      inicio: iso(f.inicio) as string,
      fin: iso(f.fin) as string,
      estado: f.estado,
      profesionalId: f.profesional_id,
      profesionalNombre: f.profesional_nombre,
      documentoTipo,
      documentoNumero,
    }));
  }

  /** Turno mínimo con su profesional (respuestas del webhook y del chatbot). */
  async turnoBasico(
    trx: Trx,
    turnoId: string,
  ): Promise<{
    profesionalId: string;
    profesionalNombre: string | null;
    inicio: string;
    fin: string;
    estado: string;
  } | null> {
    const filas = await trx.query<{
      profesional_id: string;
      profesional_nombre: string | null;
      inicio: string | Date;
      fin: string | Date;
      estado: string;
    }>(
      `select t.profesional_id, prof.nombre_completo as profesional_nombre,
              t.inicio, t.fin, t.estado
         from turnos t
         left join profesionales prof
           on prof.tenant_id = t.tenant_id and prof.id = t.profesional_id
        where t.id = $1 and t.eliminado_en is null`,
      [turnoId],
    );
    const f = filas[0];
    if (!f) return null;
    return {
      profesionalId: f.profesional_id,
      profesionalNombre: f.profesional_nombre,
      inicio: iso(f.inicio) as string,
      fin: iso(f.fin) as string,
      estado: f.estado,
    };
  }

  /** `agenda.maxTurnosActivosPorDocumento` de la configuración del tenant (RN-2.8). */
  async maxTurnosActivosPorDocumento(trx: Trx): Promise<number> {
    const filas = await trx.query<{ tope: number | null }>(
      `select (datos -> 'agenda' ->> 'maxTurnosActivosPorDocumento')::int as tope
         from configuracion
        limit 1`,
    );
    return filas[0]?.tope ?? 2;
  }

  // ── Conversaciones del chatbot ────────────────────────────────────────────

  async conversacionPorTelefono(trx: Trx, telefono: string): Promise<ConversacionChatbot | null> {
    const filas = await trx.query<{
      id: string;
      telefono: string;
      paso: string;
      datos: Record<string, unknown>;
      expira_en: string | Date;
    }>(
      `select id, telefono, paso, datos, expira_en
         from conversaciones_chatbot
        where telefono = $1`,
      [telefono],
    );
    const f = filas[0];
    if (!f) return null;
    return {
      id: f.id,
      telefono: f.telefono,
      paso: f.paso as ConversacionChatbot['paso'],
      datos: f.datos ?? {},
      expiraEn: new Date(f.expira_en),
    };
  }

  async guardarConversacion(
    trx: Trx,
    e: { telefono: string; paso: string; datos: Record<string, unknown>; expiraEn: Date },
  ): Promise<void> {
    await trx.query(
      `insert into conversaciones_chatbot(tenant_id, telefono, paso, datos, ultimo_mensaje_en, expira_en)
       values ((select app.current_tenant_id()), $1, $2, $3::jsonb, now(), $4)
       on conflict (tenant_id, telefono)
       do update set paso = excluded.paso,
                     datos = excluded.datos,
                     ultimo_mensaje_en = now(),
                     expira_en = excluded.expira_en`,
      [e.telefono, e.paso, JSON.stringify(e.datos), e.expiraEn],
    );
  }

  async eliminarConversacion(trx: Trx, telefono: string): Promise<void> {
    await trx.query('delete from conversaciones_chatbot where telefono = $1', [telefono]);
  }
}
