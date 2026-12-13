import { Inject, Injectable } from '@nestjs/common';
import { DB_DRIVER, DbDriver, Trx } from '../../../database/db-driver';
import {
  ConexionCalendario,
  EstadoConexionDb,
  InicioCalendario,
  SecretoCalendario,
  SecretoParaRevocar,
  SincronizacionDetalle,
  TenantActivo,
} from '../entities/calendario.entity';

type FilaConexion = {
  id: string;
  user_id: string;
  profesional_id: string;
  estado: EstadoConexionDb;
  cuenta_google_id: string | null;
  email_cuenta: string | null;
  google_calendar_id: string | null;
  scopes: string[] | null;
  conectada_en: string | Date | null;
  ultimo_error_codigo: string | null;
};

type FilaSecreto = {
  conexion_id: string;
  refresh_token_cifrado: Buffer;
  clave_datos_envuelta: Buffer;
  version_clave: number;
  version_secreto: number;
  revocacion_pendiente: boolean;
  revocacion_intentos: number;
  revocacion_limite_en: string | Date | null;
  proxima_revocacion_en: string | Date | null;
  user_id: string;
};

function iso(valor: string | Date | null): string | null {
  if (valor === null) return null;
  return valor instanceof Date ? valor.toISOString() : new Date(valor).toISOString();
}

function mapearConexion(f: FilaConexion): ConexionCalendario {
  return {
    id: f.id,
    userId: f.user_id,
    profesionalId: f.profesional_id,
    estado: f.estado,
    cuentaGoogleId: f.cuenta_google_id,
    emailCuenta: f.email_cuenta,
    googleCalendarId: f.google_calendar_id,
    scopes: f.scopes,
    conectadaEn: iso(f.conectada_en),
    ultimoErrorCodigo: f.ultimo_error_codigo,
  };
}

function mapearSecreto(f: FilaSecreto): SecretoCalendario & {
  proximaRevocacionEn: string | null;
} {
  return {
    conexionId: f.conexion_id,
    refreshTokenCifrado: f.refresh_token_cifrado,
    claveDatosEnvuelta: f.clave_datos_envuelta,
    versionClave: f.version_clave,
    versionSecreto: f.version_secreto,
    revocacionPendiente: f.revocacion_pendiente,
    revocacionIntentos: f.revocacion_intentos,
    revocacionLimiteEn: iso(f.revocacion_limite_en),
    proximaRevocacionEn: iso(f.proxima_revocacion_en),
    userId: f.user_id,
  };
}

@Injectable()
export class CalendarioRepository {
  constructor(@Inject(DB_DRIVER) private readonly driver: DbDriver) {}

  // ── Control plane (siempre calificado public.*) ─────────────────────────

  /**
   * Tenants activos para el barrido del worker. Va por el driver administrador:
   * `public.tenants` tiene RLS que deja a app_user sin ver filas sin contexto
   * de tenant (mismo patrón que el worker de notificaciones).
   */
  async tenantsActivos(): Promise<TenantActivo[]> {
    // Control plane como app_user: la enumeración la hace la función SECURITY
    // DEFINER app.listar_tenants_activos (FORCE RLS sobre public.tenants), así
    // la API no necesita la conexión directa de operación.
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

  /**
   * Callback sin tenant: resuelve el schema por sha256(state) en el índice
   * público de ruteo (SELECT abierto a app_user: la fila es opaca). Las
   * entradas vencidas ya no rutean.
   */
  async tenantIdPorInicio(trx: Trx, stateHash: string): Promise<string | null> {
    const filas = await trx.query<{ tenant_id: string }>(
      `select tenant_id from public.ruteo_oauth_calendario
        where state_hash = $1 and expira_en > now()`,
      [stateHash],
    );
    return filas[0]?.tenant_id ?? null;
  }

  async insertarRuteoInicio(
    trx: Trx,
    e: { stateHash: string; tenantId: string; expiraEn: string },
  ): Promise<void> {
    await trx.query(
      `insert into public.ruteo_oauth_calendario (state_hash, tenant_id, expira_en)
       values ($1, $2, $3::timestamptz)`,
      [e.stateHash, e.tenantId, e.expiraEn],
    );
  }

  async borrarRuteoInicio(trx: Trx, stateHash: string): Promise<void> {
    await trx.query(`delete from public.ruteo_oauth_calendario where state_hash = $1`, [stateHash]);
  }

  /**
   * Higiene del índice: borra rutas cuyo state_hash ya no existe en el tenant
   * (consumidas/invalidadas) o cuya expiración quedó atrás.
   */
  async limpiarRuteosHuerfanos(trx: Trx): Promise<void> {
    await trx.query(
      `delete from public.ruteo_oauth_calendario r
        where r.tenant_id = (select app.current_tenant_id())
          and (
            r.expira_en <= now()
            or not exists (
              select 1 from oauth_inicios_calendario i
               where i.tenant_id = (select app.current_tenant_id())
                 and i.state_hash = r.state_hash
            )
          )`,
    );
  }

  // ── conexiones_calendario ───────────────────────────────────────────────

  /** La conexión vigente (conectada o requiere_reconexion) del profesional. */
  async conexionVigentePorProfesional(
    trx: Trx,
    profesionalId: string,
  ): Promise<ConexionCalendario | null> {
    const filas = await trx.query<FilaConexion>(
      `select id, user_id, profesional_id, estado, cuenta_google_id, email_cuenta,
              google_calendar_id, scopes, conectada_en, ultimo_error_codigo
         from conexiones_calendario
        where tenant_id = (select app.current_tenant_id())
          and profesional_id = $1
          and estado in ('conectada', 'requiere_reconexion')
          and eliminado_en is null`,
      [profesionalId],
    );
    return filas[0] ? mapearConexion(filas[0]) : null;
  }

  /** Último calendario de aplicación conocido del profesional (reuso §4.5). */
  async ultimoGoogleCalendarId(trx: Trx, profesionalId: string): Promise<string | null> {
    const filas = await trx.query<{ google_calendar_id: string | null }>(
      `select google_calendar_id
         from conexiones_calendario
        where tenant_id = (select app.current_tenant_id())
          and profesional_id = $1
          and google_calendar_id is not null
        order by conectada_en desc nulls last, created_at desc
        limit 1`,
      [profesionalId],
    );
    return filas[0]?.google_calendar_id ?? null;
  }

  async insertarConexion(
    trx: Trx,
    e: {
      id: string;
      userId: string;
      profesionalId: string;
      cuentaGoogleId: string | null;
      emailCuenta: string | null;
      googleCalendarId: string;
      scopes: string[];
    },
  ): Promise<void> {
    await trx.query(
      `insert into conexiones_calendario (
         id, tenant_id, user_id, profesional_id, estado, cuenta_google_id,
         email_cuenta, google_calendar_id, scopes, conectada_en
       ) values (
         $1, (select app.current_tenant_id()), $2, $3, 'conectada', $4, $5, $6, $7, now()
       )`,
      [
        e.id,
        e.userId,
        e.profesionalId,
        e.cuentaGoogleId,
        e.emailCuenta,
        e.googleCalendarId,
        e.scopes,
      ],
    );
  }

  /**
   * §4.5: las conexiones anteriores vigentes del profesional quedan
   * `desconectadas` y sus pendientes canceladas, en la misma transacción que
   * inserta la nueva conexión. No toca la fila `excluirId` recién creada.
   */
  async desconectarAnteriores(
    trx: Trx,
    e: { profesionalId: string; excluirId: string },
  ): Promise<string[]> {
    const filas = await trx.query<{ id: string }>(
      `update conexiones_calendario
          set estado = 'desconectada', desconectada_en = now(),
              cuenta_google_id = null, email_cuenta = null, ultimo_error_codigo = null
        where tenant_id = (select app.current_tenant_id())
          and profesional_id = $1
          and id <> $2
          and estado in ('conectada', 'requiere_reconexion')
          and eliminado_en is null
        returning id`,
      [e.profesionalId, e.excluirId],
    );
    const ids = filas.map((f) => f.id);
    if (ids.length) {
      await trx.query(
        `update sincronizaciones_calendario
            set estado = 'cancelada', reclamada_hasta = null
          where tenant_id = (select app.current_tenant_id())
            and conexion_id = any($1::uuid[])
            and estado = 'pendiente'`,
        [ids],
      );
    }
    return ids;
  }

  /** Función definer: marca desconectada + cancela pendientes, atómico. */
  async desconectarConexion(trx: Trx, conexionId: string): Promise<boolean> {
    const filas = await trx.query<{ desconectar_conexion_calendario: boolean }>(
      'select desconectar_conexion_calendario($1::uuid)',
      [conexionId],
    );
    return filas[0]?.desconectar_conexion_calendario ?? false;
  }

  async marcarRequiereReconexion(
    trx: Trx,
    e: { conexionId: string; codigo: string },
  ): Promise<boolean> {
    const filas = await trx.query<{ id: string }>(
      `update conexiones_calendario
          set estado = 'requiere_reconexion', ultimo_error_codigo = $2
        where tenant_id = (select app.current_tenant_id())
          and id = $1
          and estado = 'conectada'
          and eliminado_en is null
        returning id`,
      [e.conexionId, e.codigo],
    );
    if (!filas.length) return false;
    await this.cancelarPendientesDeConexion(trx, e.conexionId);
    return true;
  }

  /**
   * §4.6 baja best effort: conexiones vigentes cuyo profesional perdió el
   * legajo (borrado lógico), la membresía de profesional o quedó desactivado.
   * `app.membresias_de_usuario` ya filtra usuario inactivo, validación no
   * vigente y membresía eliminada.
   */
  async conexionesConProfesionalDadoDeBaja(
    trx: Trx,
  ): Promise<{ id: string; profesionalId: string }[]> {
    const filas = await trx.query<{ id: string; profesional_id: string }>(
      `select c.id, c.profesional_id
         from conexiones_calendario c
         join profesionales p
           on p.tenant_id = c.tenant_id and p.id = c.profesional_id
        where c.tenant_id = (select app.current_tenant_id())
          and c.estado in ('conectada', 'requiere_reconexion')
          and c.eliminado_en is null
          and (
            p.eliminado_en is not null
            or not exists (
              select 1
                from app.membresias_de_usuario(c.user_id) m
               where m.tenant_id = c.tenant_id and m.rol = 'profesional'
            )
          )
        order by c.id`,
    );
    return filas.map((f) => ({ id: f.id, profesionalId: f.profesional_id }));
  }

  async actualizarGoogleCalendarId(
    trx: Trx,
    e: { conexionId: string; googleCalendarId: string },
  ): Promise<void> {
    await trx.query(
      `update conexiones_calendario set google_calendar_id = $2
        where tenant_id = (select app.current_tenant_id()) and id = $1`,
      [e.conexionId, e.googleCalendarId],
    );
  }

  // ── conexiones_calendario_secretos ──────────────────────────────────────

  async insertarSecreto(
    trx: Trx,
    e: {
      conexionId: string;
      refreshTokenCifrado: Buffer;
      claveDatosEnvuelta: Buffer;
      versionClave: number;
    },
  ): Promise<void> {
    await trx.query(
      `insert into conexiones_calendario_secretos (
         tenant_id, conexion_id, refresh_token_cifrado, clave_datos_envuelta, version_clave
       ) values ((select app.current_tenant_id()), $1, $2, $3, $4)`,
      [e.conexionId, e.refreshTokenCifrado, e.claveDatosEnvuelta, e.versionClave],
    );
  }

  /** Solo contexto sistema: la política de lectura de secretos lo exige. */
  async secretoDeConexion(trx: Trx, conexionId: string): Promise<SecretoCalendario | null> {
    const filas = await trx.query<FilaSecreto>(
      `select s.conexion_id, s.refresh_token_cifrado, s.clave_datos_envuelta,
              s.version_clave, s.version_secreto, s.revocacion_pendiente,
              s.revocacion_intentos, s.revocacion_limite_en,
              null::timestamptz as proxima_revocacion_en,
              c.user_id
         from conexiones_calendario_secretos s
         join conexiones_calendario c
           on c.tenant_id = s.tenant_id and c.id = s.conexion_id
        where s.tenant_id = (select app.current_tenant_id())
          and s.conexion_id = $1`,
      [conexionId],
    );
    return filas[0] ? mapearSecreto(filas[0]) : null;
  }

  /**
   * Escritura optimista del refresh token rotado por Google (§8.4):
   * `WHERE version_secreto = <leída>`; si otra corrida ya rotó el secreto la
   * actualización no afecta filas y el caller relee una vez, sin pisar.
   */
  async actualizarSecretoOptimista(
    trx: Trx,
    e: {
      conexionId: string;
      refreshTokenCifrado: Buffer;
      claveDatosEnvuelta: Buffer;
      versionClave: number;
      versionEsperada: number;
    },
  ): Promise<boolean> {
    const filas = await trx.query<{ conexion_id: string }>(
      `update conexiones_calendario_secretos
          set refresh_token_cifrado = $2,
              clave_datos_envuelta = $3,
              version_clave = $4,
              version_secreto = version_secreto + 1
        where tenant_id = (select app.current_tenant_id())
          and conexion_id = $1
          and version_secreto = $5
        returning conexion_id`,
      [
        e.conexionId,
        e.refreshTokenCifrado,
        e.claveDatosEnvuelta,
        e.versionClave,
        e.versionEsperada,
      ],
    );
    return filas.length > 0;
  }

  /**
   * Secretos de conexiones ya no vigentes pendientes de revocación best
   * effort (§4.4.4, §9.3.11): primer intento inmediato y reintentos solo
   * cuando `proxima_revocacion_en` venció; nunca material de una conectada.
   */
  async secretosParaRevocar(trx: Trx, limite: number): Promise<SecretoParaRevocar[]> {
    const filas = await trx.query<FilaSecreto>(
      `select s.conexion_id, s.refresh_token_cifrado, s.clave_datos_envuelta,
              s.version_clave, s.version_secreto, s.revocacion_pendiente,
              s.revocacion_intentos, s.revocacion_limite_en,
              s.proxima_revocacion_en,
              c.user_id
         from conexiones_calendario_secretos s
         join conexiones_calendario c
           on c.tenant_id = s.tenant_id and c.id = s.conexion_id
        where s.tenant_id = (select app.current_tenant_id())
          and c.estado <> 'conectada'
          and (s.revocacion_pendiente = false or s.proxima_revocacion_en <= now())
        order by s.conexion_id
        limit $1`,
      [limite],
    );
    return filas.map((f) => ({ ...mapearSecreto(f) }));
  }

  async marcarRevocacionPendiente(
    trx: Trx,
    e: { conexionId: string; proximaEn: Date; limiteEn: Date },
  ): Promise<void> {
    await trx.query(
      `update conexiones_calendario_secretos
          set revocacion_pendiente = true,
              revocacion_intentos = revocacion_intentos + 1,
              proxima_revocacion_en = $2,
              revocacion_limite_en = coalesce(revocacion_limite_en, $3)
        where tenant_id = (select app.current_tenant_id()) and conexion_id = $1`,
      [e.conexionId, e.proximaEn.toISOString(), e.limiteEn.toISOString()],
    );
  }

  /** Borrado físico deliberado de la tabla técnica de secretos (anexo §7). */
  async eliminarSecretos(trx: Trx, conexionId: string): Promise<void> {
    await trx.query(
      `delete from conexiones_calendario_secretos
        where tenant_id = (select app.current_tenant_id()) and conexion_id = $1`,
      [conexionId],
    );
  }

  // ── oauth_inicios_calendario ────────────────────────────────────────────

  async insertarInicio(
    trx: Trx,
    e: {
      id: string;
      userId: string;
      profesionalId: string;
      stateHash: string;
      pkceVerifierCifrado: Buffer;
      claveDatosEnvuelta: Buffer;
      versionClave: number;
      expiraEn: string;
    },
  ): Promise<void> {
    await trx.query(
      `insert into oauth_inicios_calendario (
         id, tenant_id, user_id, profesional_id, state_hash,
         pkce_verifier_cifrado, clave_datos_envuelta, version_clave, expira_en
       ) values ($1, (select app.current_tenant_id()), $2, $3, $4, $5, $6, $7, $8::timestamptz)`,
      [
        e.id,
        e.userId,
        e.profesionalId,
        e.stateHash,
        e.pkceVerifierCifrado,
        e.claveDatosEnvuelta,
        e.versionClave,
        e.expiraEn,
      ],
    );
  }

  /** §4.1.5: borra físicamente los inicios no usados anteriores (función definer). */
  async invalidarInicios(trx: Trx, profesionalId: string): Promise<void> {
    await trx.query('select invalidar_inicios_oauth($1::uuid)', [profesionalId]);
  }

  /**
   * Marca el inicio como usado antes del intercambio (§4.2.3) con una sola
   * escritura condicionada: state desconocido, vencido, reusado o ajeno al
   * tenant devuelven null — el callback los trata como el mismo error genérico.
   */
  async marcarInicioUsado(trx: Trx, stateHash: string): Promise<InicioCalendario | null> {
    const filas = await trx.query<{
      id: string;
      user_id: string;
      profesional_id: string;
      pkce_verifier_cifrado: Buffer;
      clave_datos_envuelta: Buffer;
      version_clave: number;
    }>(
      `update oauth_inicios_calendario
          set usado_en = now()
        where tenant_id = (select app.current_tenant_id())
          and state_hash = $1
          and usado_en is null
          and expira_en > now()
        returning id, user_id, profesional_id, pkce_verifier_cifrado,
                  clave_datos_envuelta, version_clave`,
      [stateHash],
    );
    const f = filas[0];
    if (!f) return null;
    return {
      id: f.id,
      userId: f.user_id,
      profesionalId: f.profesional_id,
      pkceVerifierCifrado: f.pkce_verifier_cifrado,
      claveDatosEnvuelta: f.clave_datos_envuelta,
      versionClave: f.version_clave,
    };
  }

  async eliminarInicio(trx: Trx, inicioId: string): Promise<void> {
    await trx.query(
      `delete from oauth_inicios_calendario
        where tenant_id = (select app.current_tenant_id()) and id = $1`,
      [inicioId],
    );
  }

  /** Limpieza operativa: usados y vencidos se eliminan físicamente (§7). */
  async limpiarIniciosVencidos(trx: Trx): Promise<void> {
    await trx.query(
      `delete from oauth_inicios_calendario
        where tenant_id = (select app.current_tenant_id())
          and (usado_en is not null or expira_en <= now())`,
    );
  }

  // ── sincronizaciones_calendario (outbox) ────────────────────────────────

  /**
   * §9.3.1-2: reclama pendientes vencidos con lease libre en una transacción
   * corta; si el worker muere el lease vence y otra corrida retoma la fila.
   */
  async reclamarPendientes(trx: Trx, limite: number, leaseMs: number): Promise<string[]> {
    const filas = await trx.query<{ id: string }>(
      `with candidatas as (
         select s.id
           from sincronizaciones_calendario s
          where s.tenant_id = (select app.current_tenant_id())
            and s.estado = 'pendiente'
            and s.programada_para <= now()
            and (s.reclamada_hasta is null or s.reclamada_hasta < now())
          order by s.programada_para, s.id
          limit $1
          for update skip locked
       )
       update sincronizaciones_calendario s
          set reclamada_en = now(),
              reclamada_hasta = now() + ($2::int * interval '1 millisecond')
         from candidatas c
        where s.id = c.id
        returning s.id`,
      [limite, leaseMs],
    );
    return filas.map((f) => f.id);
  }

  /** Lee el estado actual de turno y conexión de las filas ya reclamadas. */
  async detallePendientes(trx: Trx, ids: string[]): Promise<SincronizacionDetalle[]> {
    if (!ids.length) return [];
    const filas = await trx.query<{
      id: string;
      conexion_id: string;
      turno_id: string;
      google_event_id: string | null;
      turno_actualizado_en: string | Date;
      intentos: number;
      turno_estado: string | null;
      turno_inicio: string | Date | null;
      turno_fin: string | Date | null;
      turno_eliminado: boolean | null;
      turno_evento_id: string | null;
      conexion_estado: EstadoConexionDb;
      google_calendar_id: string | null;
      conexion_user_id: string;
      conexion_profesional_id: string;
      programada_para: string | Date;
    }>(
      `select s.id, s.conexion_id, s.turno_id, s.google_event_id,
              s.turno_actualizado_en, s.intentos, s.programada_para,
              t.estado as turno_estado, t.inicio as turno_inicio, t.fin as turno_fin,
              (t.eliminado_en is not null) as turno_eliminado,
              t.google_event_id as turno_evento_id,
              c.estado as conexion_estado, c.google_calendar_id,
              c.user_id as conexion_user_id,
              c.profesional_id as conexion_profesional_id
         from sincronizaciones_calendario s
         left join turnos t
           on t.tenant_id = s.tenant_id and t.id = s.turno_id
         join conexiones_calendario c
           on c.tenant_id = s.tenant_id and c.id = s.conexion_id
        where s.tenant_id = (select app.current_tenant_id())
          and s.id = any($1::uuid[])
        order by s.programada_para, s.id`,
      [ids],
    );
    return filas.map((f) => ({
      id: f.id,
      conexionId: f.conexion_id,
      turnoId: f.turno_id,
      googleEventId: f.google_event_id,
      turnoActualizadoEn: iso(f.turno_actualizado_en) as string,
      intentos: f.intentos,
      turno:
        f.turno_estado === null
          ? null
          : {
              estado: f.turno_estado,
              inicio: iso(f.turno_inicio) as string,
              fin: iso(f.turno_fin) as string,
              eliminado: f.turno_eliminado === true,
              googleEventId: f.turno_evento_id,
            },
      conexion: {
        estado: f.conexion_estado,
        googleCalendarId: f.google_calendar_id,
        userId: f.conexion_user_id,
        profesionalId: f.conexion_profesional_id,
      },
    }));
  }

  /** §9.2: el id opaco propuesto queda en la fila antes de llamar a Google. */
  async fijarEventoId(trx: Trx, sincId: string, eventoId: string): Promise<void> {
    await trx.query(
      `update sincronizaciones_calendario set google_event_id = $2
        where tenant_id = (select app.current_tenant_id()) and id = $1`,
      [sincId, eventoId],
    );
  }

  /**
   * Confirmación §9.3.6: la escritura de `turnos.google_event_id` y de la fila
   * quedan en la misma transacción, y la fila solo pasa a `enviada` si
   * `turno_actualizado_en` sigue igual que al reclamar. Si cambió durante la
   * llamada a Google no se marca la versión vieja como sincronizada: se limpia
   * el lease y queda pendiente para reevaluar el estado final.
   *
   * `eventoIdParaTurno`: undefined = no tocar turnos; null = limpiar el id;
   * string = guardar el id confirmado.
   */
  async confirmarSincronizacion(
    trx: Trx,
    e: {
      sincId: string;
      turnoId: string;
      versionLeida: string;
      eventoIdParaTurno?: string | null;
    },
  ): Promise<boolean> {
    if (e.eventoIdParaTurno !== undefined) {
      // La guarda del trigger salta UPDATEs que solo tocan google_event_id:
      // este confirm no puede reencolar el turno en un lazo sin fin.
      await trx.query(
        `update turnos set google_event_id = $2
          where tenant_id = (select app.current_tenant_id()) and id = $1
            and google_event_id is distinct from $2`,
        [e.turnoId, e.eventoIdParaTurno],
      );
    }
    const filas = await trx.query<{ id: string }>(
      `update sincronizaciones_calendario
          set estado = 'enviada', reclamada_hasta = null, ultimo_error_codigo = null
        where tenant_id = (select app.current_tenant_id())
          and id = $1
          and estado = 'pendiente'
          and turno_actualizado_en = $2::timestamptz
        returning id`,
      [e.sincId, e.versionLeida],
    );
    if (filas.length > 0) return true;
    // La versión cambió durante la llamada: libera el lease sin marcar.
    await this.liberarLease(trx, e.sincId);
    return false;
  }

  async liberarLease(trx: Trx, sincId: string): Promise<void> {
    await trx.query(
      `update sincronizaciones_calendario
          set reclamada_hasta = null
        where tenant_id = (select app.current_tenant_id())
          and id = $1 and estado = 'pendiente'`,
      [sincId],
    );
  }

  /** Reintento con backoff: sigue pendiente y queda programada para después. */
  async reprogramarPendiente(
    trx: Trx,
    e: { sincId: string; intentos: number; errorCodigo: string; programadaPara: Date },
  ): Promise<void> {
    await trx.query(
      `update sincronizaciones_calendario
          set intentos = $2, ultimo_error_codigo = $3,
              programada_para = $4::timestamptz, reclamada_hasta = null
        where tenant_id = (select app.current_tenant_id())
          and id = $1 and estado = 'pendiente'`,
      [e.sincId, e.intentos, e.errorCodigo, e.programadaPara.toISOString()],
    );
  }

  /** Tope de reintentos o error definitivo: queda como señal de incidente. */
  async marcarFallida(
    trx: Trx,
    e: { sincId: string; intentos: number; errorCodigo: string },
  ): Promise<void> {
    await trx.query(
      `update sincronizaciones_calendario
          set estado = 'fallida', intentos = $2,
              ultimo_error_codigo = $3, reclamada_hasta = null
        where tenant_id = (select app.current_tenant_id())
          and id = $1 and estado = 'pendiente'`,
      [e.sincId, e.intentos, e.errorCodigo],
    );
  }

  async cancelarPendientesDeConexion(trx: Trx, conexionId: string): Promise<void> {
    await trx.query(
      `update sincronizaciones_calendario
          set estado = 'cancelada', reclamada_hasta = null
        where tenant_id = (select app.current_tenant_id())
          and conexion_id = $1 and estado = 'pendiente'`,
      [conexionId],
    );
  }

  /**
   * §4.5/§9.4: al crear un calendario nuevo se descartan los ids del anterior
   * en turnos futuros/vigentes, para forzar una recreación limpia. Los
   * cancelados conservan el id hasta que su borrado confirme o falle 404.
   */
  async descartarEventIdsFuturos(trx: Trx, profesionalId: string): Promise<void> {
    await trx.query(
      `update turnos set google_event_id = null
        where tenant_id = (select app.current_tenant_id())
          and profesional_id = $1
          and google_event_id is not null
          and estado <> 'cancelado'
          and eliminado_en is null
          and fin > now()`,
      [profesionalId],
    );
  }

  /**
   * §4.2.10/§4.5/§9.4: encola turnos futuros/vigentes no cancelados y los que
   * conservan google_event_id (p.ej. cancelados mientras estaba desconectada,
   * para borrar su espejo). La función encola solo si hay conexión `conectada`.
   */
  async encolarTurnosProfesional(trx: Trx, profesionalId: string): Promise<void> {
    await trx.query(
      `select encolar_sincronizacion_turno(t.id)
         from turnos t
        where t.tenant_id = (select app.current_tenant_id())
          and t.profesional_id = $1
          and (
            (t.estado <> 'cancelado' and t.eliminado_en is null and t.fin > now())
            or t.google_event_id is not null
          )`,
      [profesionalId],
    );
  }
}
