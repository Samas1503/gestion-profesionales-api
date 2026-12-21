import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { configureApp } from '../../../src/app.setup';
import { DB_DRIVER } from '../../../src/database/db-driver';
import { PgliteDriver } from '../../../src/database/drivers/pglite.driver';
import { nombreSchemaTenant } from '../../../src/database/provisionamiento/schema-nombre';
import {
  ClaveUsuarioDev,
  TENANT_DEMO_ID,
  TENANT_DEMO_SLUG,
  USUARIOS_DEV,
} from '../../../src/modules/auth/drivers/usuarios-dev';
import { DevAuthDriver } from '../../../src/modules/auth/drivers/dev-auth.driver';
import { TransactionRunner } from '../../../src/database/transaction-runner';
import {
  ErrorGoogle,
  EventoEspejo,
  GOOGLE_CALENDAR_CLIENT,
  GoogleCalendarClient,
  IdentidadCuentaGoogle,
  SCOPE_CALENDAR,
  TokensGoogle,
} from '../../../src/modules/integracion-calendario/providers/google-calendar.client';
import { CalendarioWorkerService } from '../../../src/modules/integracion-calendario/services/calendario-worker.service';
import { CifradoTokensService } from '../../../src/modules/integracion-calendario/services/cifrado-tokens.service';
import { sha256Hex } from '../../../src/modules/integracion-calendario/services/pkce';
import { CalendarioRepository } from '../../../src/modules/integracion-calendario/repositories/calendario.repository';
import {
  crearBaseDePrueba,
  insertarMembresia,
  insertarTenantFicticio,
} from '../../helpers/base-de-prueba';
import { secretoAleatorio } from '../../helpers/secretos-de-prueba';

// ConfigModule captura process.env al evaluar el decorator de AppModule: las
// variables GOOGLE_* se fijan ANTES del import dinámico de app.module en
// beforeAll (mismo patrón que notificaciones.e2e-spec.ts).
const SECRETO = secretoAleatorio();

function tokenPropio(clave: ClaveUsuarioDev): string {
  return new DevAuthDriver(SECRETO, 'test').firmar(USUARIOS_DEV[clave]);
}
const auth = (clave: ClaveUsuarioDev) => ({
  Authorization: `Bearer ${tokenPropio(clave)}`,
});

const SCHEMA = nombreSchemaTenant(TENANT_DEMO_ID, TENANT_DEMO_SLUG);
const FRONTEND_URL = 'https://frontend-ficticio.test/agenda/integraciones';
const PROF_A = '30000000-0000-4000-8000-0000000000a1';
const PROF_B = '30000000-0000-4000-8000-0000000000b1';
const REFRESH_MOCK = 'rt-refresh-ficticio-del-mock';
const SCOPES_COMPLETOS = `openid email ${SCOPE_CALENDAR}`;

function errorGoogle(
  status: number,
  extra: ConstructorParameters<typeof ErrorGoogle>[2] = { reintentable: false },
): ErrorGoogle {
  return new ErrorGoogle(`google ${status}`, `GOOGLE_${status}`, extra);
}

/** Cliente Google de prueba: captura llamadas, emula Calendar y puede fallar. */
class GoogleDePrueba implements GoogleCalendarClient {
  scopesConcedidos = SCOPES_COMPLETOS;
  incluirRefreshToken = true;
  identidad: IdentidadCuentaGoogle = { sub: 'sub-google-ficticio', email: 'pro@ejemplo.test' };
  fallaIntercambio: ErrorGoogle | null = null;
  fallaRenovar: ErrorGoogle | null = null;
  fallaRevocar: ErrorGoogle | null = null;
  nuevoRefreshToken: string | null = null;
  calendariosInaccesibles = new Set<string>();
  /** Ids cuyo update debe fallar con 404 aunque el evento exista en el mapa. */
  forzar404EnUpdate = new Set<string>();
  eventos = new Map<string, Record<string, unknown> | (EventoEspejo & { id?: string })>();
  llamadas: { metodo: string; calId?: string; evId?: string }[] = [];
  revocados: string[] = [];
  userInfoLlamadas = 0;
  private proximoCalendar = 0;

  reset(): void {
    this.scopesConcedidos = SCOPES_COMPLETOS;
    this.incluirRefreshToken = true;
    this.identidad = { sub: 'sub-google-ficticio', email: 'pro@ejemplo.test' };
    this.fallaIntercambio = null;
    this.fallaRenovar = null;
    this.fallaRevocar = null;
    this.nuevoRefreshToken = null;
    this.calendariosInaccesibles.clear();
    this.forzar404EnUpdate.clear();
    this.eventos.clear();
    this.llamadas = [];
    this.revocados = [];
    this.userInfoLlamadas = 0;
  }

  async intercambiarCodigo(): Promise<TokensGoogle> {
    if (this.fallaIntercambio) throw this.fallaIntercambio;
    return {
      accessToken: 'at-mock',
      refreshToken: this.incluirRefreshToken ? REFRESH_MOCK : undefined,
      scope: this.scopesConcedidos,
      expiresInSeg: 3600,
    };
  }

  async renovarAccessToken(): Promise<TokensGoogle> {
    if (this.fallaRenovar) throw this.fallaRenovar;
    const rt = this.nuevoRefreshToken;
    this.nuevoRefreshToken = null;
    return { accessToken: 'at-mock', refreshToken: rt ?? undefined, expiresInSeg: 3600 };
  }

  async revocarToken(token: string): Promise<void> {
    if (this.fallaRevocar) throw this.fallaRevocar;
    this.revocados.push(token);
  }

  async obtenerUserInfo(): Promise<IdentidadCuentaGoogle> {
    this.userInfoLlamadas += 1;
    return this.identidad;
  }

  async obtenerCalendario(_at: string, calendarId: string): Promise<void> {
    this.llamadas.push({ metodo: 'calendars.get', calId: calendarId });
    if (this.calendariosInaccesibles.has(calendarId)) {
      throw errorGoogle(404, { reintentable: false, noEncontrado: true });
    }
  }

  async crearCalendario(_at: string, summary: string): Promise<string> {
    const id = `cal-mock-${++this.proximoCalendar}`;
    this.llamadas.push({ metodo: 'calendars.insert', calId: id });
    this.eventos.set(`cal:${id}`, { summary });
    return id;
  }

  async insertarEvento(
    _at: string,
    calId: string,
    evento: EventoEspejo & { id: string },
  ): Promise<void> {
    const evId = evento.id;
    this.llamadas.push({ metodo: 'events.insert', calId, evId });
    const clave = `${calId}|${evId}`;
    if (this.eventos.has(clave)) {
      throw errorGoogle(409, { reintentable: false, conflicto: true });
    }
    this.eventos.set(clave, evento);
  }

  async actualizarEvento(
    _at: string,
    calId: string,
    evId: string,
    evento: EventoEspejo,
  ): Promise<void> {
    this.llamadas.push({ metodo: 'events.update', calId, evId });
    const clave = `${calId}|${evId}`;
    // El 404 forzado es one-shot: la reconciliación posterior ve el evento.
    if (this.forzar404EnUpdate.delete(evId) || !this.eventos.has(clave)) {
      throw errorGoogle(404, { reintentable: false, noEncontrado: true });
    }
    this.eventos.set(clave, { id: evId, ...evento });
  }

  async borrarEvento(_at: string, calId: string, evId: string): Promise<void> {
    this.llamadas.push({ metodo: 'events.delete', calId, evId });
    if (!this.eventos.has(`${calId}|${evId}`)) {
      throw errorGoogle(404, { reintentable: false, noEncontrado: true });
    }
    this.eventos.delete(`${calId}|${evId}`);
  }
}

async function q(
  driver: PgliteDriver,
  sql: string,
  params: unknown[] = [],
): Promise<Record<string, unknown>[]> {
  return (await driver.consultarComoAdministrador(sql, params)) as Record<string, unknown>[];
}

async function reservarTurnoFicticio(
  driver: PgliteDriver,
  profesionalId = PROF_A,
  documento = '30999111',
  horaOffset = 0,
): Promise<string> {
  const filas = await q(
    driver,
    `select ${SCHEMA}.reservar_turno($1,'DNI',$2,'Paciente Ejemplo','+5493884000000',
       (now() + interval '2 days' + ($3 || ' hours')::interval),
       (now() + interval '2 days 30 minutes' + ($3 || ' hours')::interval),
       'web', null, null) as id`,
    [profesionalId, documento, horaOffset],
  );
  return String(filas[0].id);
}

describe('Integración Google Calendar (anexo etapa 2)', () => {
  let app: INestApplication;
  let driver: PgliteDriver;
  let google: GoogleDePrueba;
  let cerrar: () => Promise<void>;
  let worker: CalendarioWorkerService;
  let runner: TransactionRunner;
  let repo: CalendarioRepository;
  let cifrado: CifradoTokensService;

  const postConexion = (clave: ClaveUsuarioDev = 'profesional') =>
    request(app.getHttpServer()).post('/v1/agenda/calendario/conexion').set(auth(clave));
  const getConexion = (clave: ClaveUsuarioDev = 'profesional') =>
    request(app.getHttpServer()).get('/v1/agenda/calendario/conexion').set(auth(clave));
  const deleteConexion = (clave: ClaveUsuarioDev = 'profesional') =>
    request(app.getHttpServer()).delete('/v1/agenda/calendario/conexion').set(auth(clave));
  const callback = (params: Record<string, string>) =>
    request(app.getHttpServer()).get('/v1/agenda/calendario/google/callback').query(params);

  /** POST de inicio → extrae el state de la URL devuelta. */
  async function iniciarOAuth(clave: ClaveUsuarioDev = 'profesional') {
    const res = await postConexion(clave).expect(200);
    const url = new URL(res.body.urlAutorizacion);
    return { res, state: url.searchParams.get('state') as string, url };
  }

  /** Flujo completo feliz: inicio + callback → conexión `conectada`. */
  async function conectar(clave: ClaveUsuarioDev = 'profesional') {
    const { state } = await iniciarOAuth(clave);
    const res = await callback({ code: 'codigo-ficticio', state }).expect(302);
    expect(res.headers.location).toContain('calendario=conectado');
    return res;
  }

  /** Deja al profesional sin conexión vigente (idempotente). */
  async function asegurarDesconectado(clave: ClaveUsuarioDev = 'profesional') {
    google.reset();
    await deleteConexion(clave).expect(204);
    google.reset();
  }

  async function conexionVigente(profesionalId = PROF_A) {
    const filas = await q(
      driver,
      `select * from ${SCHEMA}.conexiones_calendario
        where profesional_id = $1 and estado in ('conectada','requiere_reconexion')
          and eliminado_en is null`,
      [profesionalId],
    );
    return filas[0] ?? null;
  }

  beforeAll(async () => {
    const base = await crearBaseDePrueba();
    driver = base.driver;
    await insertarTenantFicticio(driver, {
      id: TENANT_DEMO_ID,
      slug: TENANT_DEMO_SLUG,
      nombre: 'Colegio Demo',
    });
    await insertarMembresia(driver, {
      tenantId: TENANT_DEMO_ID,
      userId: USUARIOS_DEV.profesional,
      rol: 'profesional',
    });
    await insertarMembresia(driver, {
      tenantId: TENANT_DEMO_ID,
      userId: USUARIOS_DEV['profesional-b'],
      rol: 'profesional',
    });
    await insertarMembresia(driver, {
      tenantId: TENANT_DEMO_ID,
      userId: USUARIOS_DEV.secretaria,
      rol: 'secretaria',
    });
    for (const [id, userId, nombre] of [
      [PROF_A, USUARIOS_DEV.profesional, 'Ana Ejemplo'],
      [PROF_B, USUARIOS_DEV['profesional-b'], 'Bruno Ejemplo'],
    ] as const) {
      await q(
        driver,
        `insert into ${SCHEMA}.profesionales(
           id, tenant_id, user_id, nombre_completo, matricula, estado_habilitacion, datos,
           nombre, apellido, fecha_alta_matricula, especialidades, lugar_atencion
         ) values ($1,$2,$3,$4,$5,'habilitado','{}'::jsonb,$6,'Ejemplo','2020-01-15','{"Podología"}','Consultorio')`,
        [id, TENANT_DEMO_ID, userId, nombre, `MP-${id.slice(-2)}`, nombre.split(' ')[0]],
      );
    }

    const anterior = { ...process.env };
    process.env.NODE_ENV = 'test';
    process.env.DB_DRIVER = 'pglite';
    process.env.PGLITE_DATA_DIR = 'memory://';
    process.env.AUTH_DRIVER = 'dev';
    process.env.DEV_AUTH_SECRET = SECRETO;
    process.env.CURSOR_SECRET = SECRETO;
    process.env.GOOGLE_CLIENT_ID = 'client-id-ficticio';
    process.env.GOOGLE_CLIENT_SECRET = 'client-secret-ficticio';
    process.env.GOOGLE_CALENDAR_REDIRECT_URI =
      'https://api-ficticia.test/v1/agenda/calendario/google/callback';
    process.env.GOOGLE_CALENDAR_FRONTEND_RESULT_URL = FRONTEND_URL;
    process.env.GOOGLE_TOKEN_ENCRYPTION_KEY = 'k'.repeat(48);
    process.env.SINCRONIZACION_CALENDARIO_INTERVALO_MS = '1000';
    for (const k of [
      'THROTTLE_GLOBAL_POR_MINUTO',
      'THROTTLE_WEBHOOK_POR_MINUTO',
      'THROTTLE_AUTH_POR_MINUTO',
      'THROTTLE_PUBLICO_POR_MINUTO',
      'THROTTLE_VERIFICACION_POR_MINUTO',
      'THROTTLE_VERIFICACION_POR_DIA',
      'THROTTLE_RESERVA_POR_MINUTO',
    ])
      process.env[k] = '100000';

    google = new GoogleDePrueba();
    const { AppModule } = await import('../../../src/app.module');
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(DB_DRIVER)
      .useValue(driver)
      .overrideProvider(GOOGLE_CALENDAR_CLIENT)
      .useValue(google)
      .compile();
    const instancia = moduleRef.createNestApplication({ rawBody: true });
    configureApp(instancia);
    await instancia.init();
    app = instancia;
    worker = app.get(CalendarioWorkerService);
    runner = app.get(TransactionRunner);
    repo = app.get(CalendarioRepository);
    cifrado = app.get(CifradoTokensService);
    cerrar = async () => {
      await instancia.close();
      await base.cerrar();
      for (const clave of Object.keys(process.env))
        if (!(clave in anterior)) delete process.env[clave];
      Object.assign(process.env, anterior);
    };
  }, 180000);

  afterAll(async () => {
    await cerrar();
  });

  // ── Contrato HTTP del estado (§11) ──────────────────────────────────────

  it('GET conexión sin conectar: 200 sin_conexion con el DTO exacto', async () => {
    await asegurarDesconectado();
    const res = await getConexion().expect(200);
    expect(res.body).toEqual({
      estado: 'sin_conexion',
      cuentaEmail: null,
      conectadaEn: null,
      ultimoErrorCodigo: null,
    });
  });

  it('rutas de conexión exigen el permiso integracion.conectar (profesional propio)', async () => {
    await request(app.getHttpServer()).get('/v1/agenda/calendario/conexion').expect(401);
    await postConexion('secretaria').expect(403);
    await getConexion('secretaria').expect(403);
    await deleteConexion('secretaria').expect(403);
    // Profesional sin legajo vinculado: 403 genérico del vínculo propio.
    await insertarMembresia(driver, {
      tenantId: TENANT_DEMO_ID,
      userId: USUARIOS_DEV['profesional-sin-legajo'],
      rol: 'profesional',
    });
    await postConexion('profesional-sin-legajo').expect(403);
  });

  // ── Inicio OAuth (§4.1) ─────────────────────────────────────────────────

  it('POST inicio: URL completa, Cache-Control no-store y solo hash/verifier cifrado en base', async () => {
    await asegurarDesconectado();
    const { res, state, url } = await iniciarOAuth();
    expect(res.headers['cache-control']).toBe('no-store');
    expect(url.origin + url.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth');
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    expect(url.searchParams.get('scope')).toBe(SCOPES_COMPLETOS);
    expect(res.body.expiraEn).toBeTruthy();

    const inicios = await q(
      driver,
      `select state_hash, pkce_verifier_cifrado, usado_en, expira_en
         from ${SCHEMA}.oauth_inicios_calendario where profesional_id = $1`,
      [PROF_A],
    );
    expect(inicios).toHaveLength(1);
    // Solo sha256(state); ni state ni code_verifier en claro en la fila.
    expect(inicios[0].state_hash).toBe(sha256Hex(state));
    const crudo = (inicios[0].pkce_verifier_cifrado as Buffer).toString('latin1');
    expect(crudo).not.toContain(state);
    expect(crudo).not.toMatch(/^[A-Za-z0-9_-]{43,128}$/);

    const rutas = await q(
      driver,
      `select state_hash, tenant_id from public.ruteo_oauth_calendario`,
    );
    expect(rutas.map((r) => r.state_hash)).toContain(sha256Hex(state));
  });

  it('un nuevo inicio invalida los inicios anteriores no usados del profesional (§4.1.5)', async () => {
    await asegurarDesconectado();
    const primero = await iniciarOAuth();
    const segundo = await iniciarOAuth();
    expect(segundo.state).not.toBe(primero.state);
    // El primer state ya no resuelve: callback → error genérico.
    const res = await callback({ code: 'x', state: primero.state }).expect(302);
    expect(res.headers.location).toContain('calendario=error');
    // Solo queda el último inicio.
    const inicios = await q(
      driver,
      `select count(*)::int as n from ${SCHEMA}.oauth_inicios_calendario where profesional_id = $1`,
      [PROF_A],
    );
    expect(inicios[0].n).toBe(1);
    const rutas = await q(
      driver,
      `select state_hash from public.ruteo_oauth_calendario where state_hash = $1`,
      [sha256Hex(primero.state)],
    );
    expect(rutas).toHaveLength(0);
  });

  // ── Callback OAuth (§4.2) ───────────────────────────────────────────────

  it('callback con state desconocido: 302 al error genérico, sin tocar la base', async () => {
    await asegurarDesconectado();
    const res = await callback({ code: 'x', state: 'state-inventado' }).expect(302);
    expect(res.headers.location).toBe(`${FRONTEND_URL}?calendario=error`);
    expect(await conexionVigente()).toBeNull();
  });

  it('callback con error=access_denied: 302 error y el inicio queda consumido', async () => {
    await asegurarDesconectado();
    const { state } = await iniciarOAuth();
    const res = await callback({ error: 'access_denied', state }).expect(302);
    expect(res.headers.location).toContain('calendario=error');
    // Replay: el inicio ya no existe.
    const res2 = await callback({ code: 'x', state }).expect(302);
    expect(res2.headers.location).toContain('calendario=error');
    expect(await conexionVigente()).toBeNull();
  });

  it('callback feliz: 302 conectado, conexión activa y redirect sin datos sensibles', async () => {
    await asegurarDesconectado();
    // Un turno futuro previo queda encolado por la sincronización inicial.
    const turnoId = await reservarTurnoFicticio(driver, PROF_A, '30111222', 3);
    const { state } = await iniciarOAuth();
    const res = await callback({ code: 'codigo-ficticio', state }).expect(302);

    // §4.2.11 + §14: redirect opaco al frontend configurado, sin code/state/email.
    expect(res.headers.location).toBe(`${FRONTEND_URL}?calendario=conectado`);
    expect(res.headers.location).not.toContain(state);
    expect(res.headers.location).not.toContain('codigo-ficticio');
    expect(res.headers.location).not.toContain('pro@ejemplo.test');
    // §4.2: no-store + no-referrer en la respuesta del callback.
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.headers['referrer-policy']).toBe('no-referrer');

    const conexion = await conexionVigente();
    expect(conexion.estado).toBe('conectada');
    expect(conexion.cuenta_google_id).toBe('sub-google-ficticio');
    expect(conexion.email_cuenta).toBe('pro@ejemplo.test');
    expect(conexion.google_calendar_id).toMatch(/^cal-mock-/);
    expect(google.llamadas.some((l) => l.metodo === 'calendars.insert')).toBe(true);
    expect(google.userInfoLlamadas).toBe(1);

    // Secreto cifrado, nunca en claro.
    const secretos = await q(
      driver,
      `select refresh_token_cifrado, clave_datos_envuelta, version_clave, version_secreto
         from ${SCHEMA}.conexiones_calendario_secretos where conexion_id = $1`,
      [conexion.id],
    );
    expect(secretos).toHaveLength(1);
    const bytes = (secretos[0].refresh_token_cifrado as Buffer).toString('latin1');
    expect(bytes).not.toContain(REFRESH_MOCK);
    expect(bytes).not.toContain('rt-');
    expect(secretos[0].version_clave).toBe(1);
    expect(secretos[0].version_secreto).toBe(1);

    // El inicio y la ruta se eliminaron físicamente.
    const inicios = await q(
      driver,
      `select count(*)::int as n from ${SCHEMA}.oauth_inicios_calendario where profesional_id = $1`,
      [PROF_A],
    );
    expect(inicios[0].n).toBe(0);
    const rutas = await q(
      driver,
      `select count(*)::int as n from public.ruteo_oauth_calendario where state_hash = $1`,
      [sha256Hex(state)],
    );
    expect(rutas[0].n).toBe(0);

    // §4.2.10: el turno futuro quedó encolado en la sincronización inicial.
    const pendientes = await q(
      driver,
      `select estado from ${SCHEMA}.sincronizaciones_calendario where turno_id = $1`,
      [turnoId],
    );
    expect(pendientes.map((p) => p.estado)).toEqual(['pendiente']);

    // El estado visible muestra la cuenta (solo al propio profesional).
    const estado = await getConexion().expect(200);
    expect(estado.body.estado).toBe('conectada');
    expect(estado.body.cuentaEmail).toBe('pro@ejemplo.test');
    expect(estado.body.conectadaEn).toBeTruthy();
  });

  it('replay del callback: el mismo state no crea una segunda conexión', async () => {
    await asegurarDesconectado();
    const { state } = await iniciarOAuth();
    await callback({ code: 'codigo-ficticio', state }).expect(302);
    const res = await callback({ code: 'codigo-ficticio', state }).expect(302);
    expect(res.headers.location).toContain('calendario=error');
    const filas = await q(
      driver,
      `select estado from ${SCHEMA}.conexiones_calendario where profesional_id = $1 order by created_at`,
      [PROF_A],
    );
    expect(filas.filter((f) => f.estado === 'conectada')).toHaveLength(1);
  });

  it('callback sin refresh_token no activa la conexión (§4.2.6)', async () => {
    await asegurarDesconectado();
    google.incluirRefreshToken = false;
    const { state } = await iniciarOAuth();
    const res = await callback({ code: 'codigo', state }).expect(302);
    expect(res.headers.location).toContain('calendario=error');
    // Los tokens recibidos se revocaron best effort antes de descartarse.
    expect(google.revocados).toContain('at-mock');
    expect(await conexionVigente()).toBeNull();
  });

  it('callback sin scope de Calendar no activa la conexión (§4.2.6)', async () => {
    await asegurarDesconectado();
    google.scopesConcedidos = 'openid email';
    const { state } = await iniciarOAuth();
    const res = await callback({ code: 'codigo', state }).expect(302);
    expect(res.headers.location).toBe(`${FRONTEND_URL}?calendario=error`);
    expect(google.revocados).toContain(REFRESH_MOCK);
    expect(await conexionVigente()).toBeNull();
  });

  it('POST con conexión activa: 409 INTEGRACION_YA_CONECTADA en problem+json', async () => {
    await asegurarDesconectado();
    await conectar();
    const res = await postConexion().expect(409);
    expect(res.headers['content-type']).toContain('application/problem+json');
    expect(res.body.codigo).toBe('INTEGRACION_YA_CONECTADA');
    expect(res.body.status).toBe(409);
  });

  // ── Desconexión y reconexión (§4.4, §4.5) ───────────────────────────────

  it('DELETE: 204 idempotente, limpia email/sub, revoca y borra el secreto físicamente', async () => {
    await asegurarDesconectado();
    await conectar();
    const conexion = await conexionVigente();
    const res = await deleteConexion().expect(204);
    void res;
    // Segunda vez también 204.
    await deleteConexion().expect(204);

    const filas = await q(
      driver,
      `select estado, cuenta_google_id, email_cuenta, desconectada_en
         from ${SCHEMA}.conexiones_calendario where id = $1`,
      [conexion.id],
    );
    expect(filas[0].estado).toBe('desconectada');
    expect(filas[0].cuenta_google_id).toBeNull();
    expect(filas[0].email_cuenta).toBeNull();
    expect(filas[0].desconectada_en).not.toBeNull();

    // Revocó el refresh token y la copia operativa se eliminó físicamente.
    expect(google.revocados).toEqual([REFRESH_MOCK]);
    const secretos = await q(
      driver,
      `select count(*)::int as n from ${SCHEMA}.conexiones_calendario_secretos where conexion_id = $1`,
      [conexion.id],
    );
    expect(secretos[0].n).toBe(0);

    const estado = await getConexion().expect(200);
    expect(estado.body.estado).toBe('sin_conexion');
    expect(estado.body.cuentaEmail).toBeNull();
  });

  it('revocación con fallo transitorio retiene el material pendiente y el worker lo elimina al confirmar', async () => {
    await asegurarDesconectado();
    await conectar();
    const conexion = await conexionVigente();
    google.fallaRevocar = errorGoogle(503, { reintentable: true });
    await deleteConexion().expect(204);

    let secreto = (
      await q(
        driver,
        `select revocacion_pendiente, revocacion_intentos, proxima_revocacion_en, revocacion_limite_en
           from ${SCHEMA}.conexiones_calendario_secretos where conexion_id = $1`,
        [conexion.id],
      )
    )[0];
    expect(secreto.revocacion_pendiente).toBe(true);
    expect(Number(secreto.revocacion_intentos)).toBe(1);
    expect(secreto.revocacion_limite_en).not.toBeNull();

    // El material retenido nunca se usa para sincronizar (§4.4.4): al
    // recuperarse Google, el barrido lo revoca y lo borra físicamente.
    google.fallaRevocar = null;
    await q(
      driver,
      `update ${SCHEMA}.conexiones_calendario_secretos set proxima_revocacion_en = now() - interval '1 s'
        where conexion_id = $1`,
      [conexion.id],
    );
    await worker.procesarVencidas();
    secreto = (
      await q(
        driver,
        `select count(*)::int as n from ${SCHEMA}.conexiones_calendario_secretos where conexion_id = $1`,
        [conexion.id],
      )
    )[0];
    expect(secreto.n).toBe(0);
    expect(google.revocados).toEqual([REFRESH_MOCK]);
  });

  it('reconexión crea fila nueva: la anterior queda desconectada con secreto solo para revocación', async () => {
    await asegurarDesconectado();
    await conectar();
    const primera = await conexionVigente();
    // La reconexión no pasa por INTEGRACION_YA_CONECTADA porque primero hay que
    // desconectar o estar en requiere_reconexion: simulamos el camino real.
    await deleteConexion().expect(204);
    const secretoViejo = (
      await q(
        driver,
        `select count(*)::int as n from ${SCHEMA}.conexiones_calendario_secretos where conexion_id = $1`,
        [primera.id],
      )
    )[0];
    expect(secretoViejo.n).toBe(0); // revocada y borrada en la desconexión.

    await conectar();
    const vigente = await conexionVigente();
    expect(vigente.id).not.toBe(primera.id);
    // La fila anterior quedó desconectada y hay una sola conectada vigente.
    const anterior = (
      await q(driver, `select estado from ${SCHEMA}.conexiones_calendario where id = $1`, [
        primera.id,
      ])
    )[0];
    expect(anterior.estado).toBe('desconectada');
    const conectadas = await q(
      driver,
      `select count(*)::int as n from ${SCHEMA}.conexiones_calendario
        where profesional_id = $1 and estado = 'conectada' and eliminado_en is null`,
      [PROF_A],
    );
    expect(conectadas[0].n).toBe(1);
    // Reutilizó el calendario de la conexión anterior (§4.5: no duplicar
    // calendarios si el calendario de aplicación sigue accesible).
    expect(vigente.google_calendar_id).toBe(primera.google_calendar_id);
  });

  // ── Worker outbox (§9) ──────────────────────────────────────────────────

  it('sincronización crea el evento espejo con el payload mínimo y guarda el id', async () => {
    await asegurarDesconectado();
    const turnoId = await reservarTurnoFicticio(driver, PROF_A, '30111001', 4);
    await conectar();
    google.llamadas = [];
    await worker.procesarVencidas();

    const turno = (
      await q(driver, `select google_event_id from ${SCHEMA}.turnos where id = $1`, [turnoId])
    )[0];
    // Puede haber inserts de otros turnos (sincronización inicial): localizar
    // el de ESTE turno por el id confirmado.
    const insert = google.llamadas.find(
      (l) => l.metodo === 'events.insert' && l.evId === turno.google_event_id,
    );
    expect(insert).toBeDefined();
    const evento = google.eventos.get(`${insert!.calId}|${insert!.evId}`);
    expect(evento).toBeDefined();
    expect(evento).toMatchObject({
      summary: 'Turno',
      visibility: 'private',
      reminders: { useDefault: true },
    });
    expect(evento).not.toHaveProperty('description');
    expect(evento).not.toHaveProperty('location');
    expect(evento).not.toHaveProperty('attendees');
    expect(JSON.stringify(evento)).not.toContain('Paciente Ejemplo');
    expect(JSON.stringify(evento)).not.toContain('30111001');
    expect(insert!.evId).toMatch(/^[0-9a-v]{32}$/);
    const fila = (
      await q(
        driver,
        `select estado from ${SCHEMA}.sincronizaciones_calendario where turno_id = $1`,
        [turnoId],
      )
    )[0];
    expect(fila.estado).toBe('enviada');
  });

  it('reprogramar actualiza el evento y cancelar borra el espejo y limpia el id', async () => {
    await asegurarDesconectado();
    await conectar();
    const turnoId = await reservarTurnoFicticio(driver, PROF_A, '30111002', 5);
    await worker.procesarVencidas();
    const eventoId = (
      await q(driver, `select google_event_id from ${SCHEMA}.turnos where id = $1`, [turnoId])
    )[0].google_event_id as string;

    // Reprogramación: UPDATE de inicio/fin → PUT al mismo evento.
    await q(
      driver,
      `update ${SCHEMA}.turnos set inicio = inicio + interval '10 minutes', fin = fin + interval '10 minutes' where id = $1`,
      [turnoId],
    );
    google.llamadas = [];
    await worker.procesarVencidas();
    const update = google.llamadas.find((l) => l.metodo === 'events.update' && l.evId === eventoId);
    expect(update).toBeDefined();

    // Cancelación → DELETE del espejo + limpieza del id.
    await q(driver, `update ${SCHEMA}.turnos set estado = 'cancelado' where id = $1`, [turnoId]);
    google.llamadas = [];
    await worker.procesarVencidas();
    expect(
      google.llamadas.find((l) => l.metodo === 'events.delete' && l.evId === eventoId),
    ).toBeDefined();
    const turno = (
      await q(driver, `select google_event_id from ${SCHEMA}.turnos where id = $1`, [turnoId])
    )[0];
    expect(turno.google_event_id).toBeNull();
  });

  it('el trigger no reencola cuando el worker solo toca google_event_id (guarda §9)', async () => {
    await asegurarDesconectado();
    await conectar();
    const turnoId = await reservarTurnoFicticio(driver, PROF_A, '30111003', 6);
    await worker.procesarVencidas();
    const pendientes = await q(
      driver,
      `select count(*)::int as n from ${SCHEMA}.sincronizaciones_calendario
        where turno_id = $1 and estado = 'pendiente'`,
      [turnoId],
    );
    expect(pendientes[0].n).toBe(0); // sin lazo de reencolado
  });

  it('invalid_grant al renovar: requiere_reconexion, pendientes canceladas y secreto revocado por barrido', async () => {
    await asegurarDesconectado();
    await conectar();
    const conexion = await conexionVigente();
    await reservarTurnoFicticio(driver, PROF_A, '30111004', 7);
    google.fallaRenovar = new ErrorGoogle('revocado', 'GOOGLE_INVALID_GRANT', {
      reintentable: false,
      invalidGrant: true,
    });
    await worker.procesarVencidas();

    const c = (
      await q(
        driver,
        `select estado, ultimo_error_codigo from ${SCHEMA}.conexiones_calendario where id = $1`,
        [conexion.id],
      )
    )[0];
    expect(c.estado).toBe('requiere_reconexion');
    expect(c.ultimo_error_codigo).toBe('GOOGLE_INVALID_GRANT');
    const pendientes = await q(
      driver,
      `select count(*)::int as n from ${SCHEMA}.sincronizaciones_calendario
        where conexion_id = $1 and estado = 'pendiente'`,
      [conexion.id],
    );
    expect(pendientes[0].n).toBe(0);

    // §9.3.11: el secreto inutilizable se revoca best effort y se elimina.
    google.fallaRenovar = null;
    await worker.procesarVencidas();
    expect(google.revocados).toContain(REFRESH_MOCK);
    const secreto = await q(
      driver,
      `select count(*)::int as n from ${SCHEMA}.conexiones_calendario_secretos where conexion_id = $1`,
      [conexion.id],
    );
    expect(secreto[0].n).toBe(0);

    const estado = await getConexion().expect(200);
    expect(estado.body.estado).toBe('requiere_reconexion');
    expect(estado.body.ultimoErrorCodigo).toBe('GOOGLE_INVALID_GRANT');
  });

  it('reconexión limpia eventos de turnos cancelados mientras estaba desconectada (§4.5)', async () => {
    await asegurarDesconectado();
    await conectar();
    const turnoId = await reservarTurnoFicticio(driver, PROF_A, '30111005', 8);
    await worker.procesarVencidas();
    const conexion1 = await conexionVigente();
    const eventoId = (
      await q(driver, `select google_event_id from ${SCHEMA}.turnos where id = $1`, [turnoId])
    )[0].google_event_id as string;
    expect(eventoId).toBeTruthy();

    // Desconecta y luego cancela el turno: el espejo quedó huérfano.
    await deleteConexion().expect(204);
    google.fallaRevocar = null;
    await q(driver, `update ${SCHEMA}.turnos set estado = 'cancelado' where id = $1`, [turnoId]);
    // Sin conexión conectada el trigger no encola (§9.1).
    expect(
      (
        await q(
          driver,
          `select count(*)::int as n from ${SCHEMA}.sincronizaciones_calendario where turno_id = $1 and estado = 'pendiente'`,
          [turnoId],
        )
      )[0].n,
    ).toBe(0);

    // Reconecta: la sincronización inicial encola el cancelado con id → el
    // worker intenta borrar el espejo; en el nuevo calendario da 404, que es
    // éxito idempotente y limpia el id.
    await conectar();
    const conexion2 = await conexionVigente();
    expect(conexion2.id).not.toBe(conexion1.id);
    google.llamadas = [];
    await worker.procesarVencidas();
    expect(
      google.llamadas.find((l) => l.metodo === 'events.delete' && l.evId === eventoId),
    ).toBeDefined();
    const turno = (
      await q(driver, `select google_event_id from ${SCHEMA}.turnos where id = $1`, [turnoId])
    )[0];
    expect(turno.google_event_id).toBeNull();
  });

  it('calendario de aplicación eliminado: se recrea una vez y reconstruye sin leer otros (§9.4)', async () => {
    await asegurarDesconectado();
    await conectar();
    const conexion = await conexionVigente();
    const calViejo = conexion.google_calendar_id as string;
    const turnoId = await reservarTurnoFicticio(driver, PROF_A, '30111006', 9);
    await worker.procesarVencidas();
    const eventoViejo = (
      await q(driver, `select google_event_id from ${SCHEMA}.turnos where id = $1`, [turnoId])
    )[0].google_event_id as string;

    // El usuario borró el calendario en Google.
    google.calendariosInaccesibles.add(calViejo);
    await q(
      driver,
      `update ${SCHEMA}.turnos set inicio = inicio + interval '10 minutes', fin = fin + interval '10 minutes' where id = $1`,
      [turnoId],
    );
    google.llamadas = [];
    await worker.procesarVencidas();

    const c = (
      await q(
        driver,
        `select google_calendar_id from ${SCHEMA}.conexiones_calendario where id = $1`,
        [conexion.id],
      )
    )[0];
    expect(c.google_calendar_id).not.toBe(calViejo);
    const calNuevo = c.google_calendar_id as string;
    expect(google.llamadas.filter((l) => l.metodo === 'calendars.insert')).toHaveLength(1);
    // El evento viejo se descartó y se creó uno nuevo en el nuevo calendario.
    const turno = (
      await q(driver, `select google_event_id from ${SCHEMA}.turnos where id = $1`, [turnoId])
    )[0];
    expect(turno.google_event_id).not.toBe(eventoViejo);
    const insert = google.llamadas.find(
      (l) => l.metodo === 'events.insert' && l.calId === calNuevo,
    );
    expect(insert).toBeDefined();
    expect(google.eventos.has(`${calNuevo}|${turno.google_event_id}`)).toBe(true);
  });

  it('409 en el insert se reconcilia pisando el contenido (creación ya efectuada, §9.2)', async () => {
    await asegurarDesconectado();
    await conectar();
    const conexion = await conexionVigente();
    const calId = conexion.google_calendar_id as string;
    const turnoId = await reservarTurnoFicticio(driver, PROF_A, '30111007', 10);
    // Precargar el evento: el worker propondrá un id nuevo... mejor: sembrar
    // la fila pendiente con el id propuesto ya fijado y el evento ya existente.
    const pendiente = (
      await q(
        driver,
        `select id from ${SCHEMA}.sincronizaciones_calendario where turno_id = $1 and estado = 'pendiente'`,
        [turnoId],
      )
    )[0];
    const eventoId = 'evidpreexistente0000000000000a';
    await q(
      driver,
      `update ${SCHEMA}.sincronizaciones_calendario set google_event_id = $1 where id = $2`,
      [eventoId, pendiente.id],
    );
    // El evento ya existe en Google pero el update recibe 404 forzado: el
    // reintento del insert con el mismo id responde 409 → se reconcilia (§9.2).
    google.eventos.set(`${calId}|${eventoId}`, { id: eventoId, summary: 'Turno' });
    google.forzar404EnUpdate.add(eventoId);
    await worker.procesarVencidas();
    // 404 update → insert con el mismo id → 409 → update reconciliador → enviada.
    expect(
      google.llamadas.find((l) => l.metodo === 'events.update' && l.evId === eventoId),
    ).toBeDefined();
    const turno = (
      await q(driver, `select google_event_id from ${SCHEMA}.turnos where id = $1`, [turnoId])
    )[0];
    expect(turno.google_event_id).toBe(eventoId);
  });

  it('404 al actualizar recrea el evento con el mismo id (§9.3.10)', async () => {
    await asegurarDesconectado();
    await conectar();
    const turnoId = await reservarTurnoFicticio(driver, PROF_A, '30111008', 11);
    await worker.procesarVencidas();
    const eventoId = (
      await q(driver, `select google_event_id from ${SCHEMA}.turnos where id = $1`, [turnoId])
    )[0].google_event_id as string;
    const calId = (await conexionVigente()).google_calendar_id as string;
    // El usuario borró el evento espejo a mano.
    google.eventos.delete(`${calId}|${eventoId}`);
    await q(
      driver,
      `update ${SCHEMA}.turnos set inicio = inicio + interval '10 minutes', fin = fin + interval '10 minutes' where id = $1`,
      [turnoId],
    );
    google.llamadas = [];
    await worker.procesarVencidas();
    expect(
      google.llamadas.find((l) => l.metodo === 'events.insert' && l.evId === eventoId),
    ).toBeDefined();
    expect(google.eventos.has(`${calId}|${eventoId}`)).toBe(true);
  });

  it('cambio del turno durante la llamada: no marca la versión vieja como sincronizada (§9.3.6)', async () => {
    await asegurarDesconectado();
    await conectar();
    const turnoId = await reservarTurnoFicticio(driver, PROF_A, '30111009', 12);
    // El mock muta el turno durante el insert: el confirm condicionado falla.
    const original = google.insertarEvento.bind(google);
    let mutado = false;
    google.insertarEvento = async (at, calId, evento) => {
      await original(at, calId, evento);
      if (!mutado) {
        mutado = true;
        await q(
          driver,
          `update ${SCHEMA}.turnos set inicio = inicio + interval '10 minutes', fin = fin + interval '10 minutes' where id = $1`,
          [turnoId],
        );
      }
    };
    try {
      await worker.procesarVencidas();
      const fila = (
        await q(
          driver,
          `select estado from ${SCHEMA}.sincronizaciones_calendario where turno_id = $1`,
          [turnoId],
        )
      )[0];
      expect(fila.estado).toBe('pendiente');
      await worker.procesarVencidas();
      const fila2 = (
        await q(
          driver,
          `select estado from ${SCHEMA}.sincronizaciones_calendario where turno_id = $1`,
          [turnoId],
        )
      )[0];
      expect(fila2.estado).toBe('enviada');
    } finally {
      google.insertarEvento = original;
    }
  });

  it('lease vencido permite retomar la fila tras un crash del worker (§9.3.2)', async () => {
    await asegurarDesconectado();
    await conectar();
    const turnoId = await reservarTurnoFicticio(driver, PROF_A, '30111010', 13);
    // Aislar: cancelar pendientes de turnos anteriores (reencoladas por la
    // sincronización inicial al conectar) para que no procesen en el barrido.
    await q(
      driver,
      `update ${SCHEMA}.sincronizaciones_calendario set estado = 'cancelada'
        where estado = 'pendiente' and turno_id <> $1`,
      [turnoId],
    );
    // Simular un crash: lease en el futuro → el barrido no la toca.
    await q(
      driver,
      `update ${SCHEMA}.sincronizaciones_calendario
          set reclamada_hasta = now() + interval '10 minutes'
        where turno_id = $1 and estado = 'pendiente'`,
      [turnoId],
    );
    google.llamadas = [];
    await worker.procesarVencidas();
    expect(google.llamadas.some((l) => l.metodo === 'events.insert')).toBe(false);
    // Lease vencido → la siguiente corrida la procesa.
    await q(
      driver,
      `update ${SCHEMA}.sincronizaciones_calendario
          set reclamada_hasta = now() - interval '1 s'
        where turno_id = $1 and estado = 'pendiente'`,
      [turnoId],
    );
    await worker.procesarVencidas();
    const fila = (
      await q(
        driver,
        `select estado from ${SCHEMA}.sincronizaciones_calendario where turno_id = $1`,
        [turnoId],
      )
    )[0];
    expect(fila.estado).toBe('enviada');
  });

  it('fallo transitorio reprograma con backoff y al tope queda fallida', async () => {
    await asegurarDesconectado();
    await conectar();
    const turnoId = await reservarTurnoFicticio(driver, PROF_A, '30111011', 14);
    const conexion = await conexionVigente();
    const calId = conexion.google_calendar_id as string;
    // Falla transitoria solo para los eventos: calendars.get OK, resto 500.
    const originalInsert = google.insertarEvento.bind(google);
    google.insertarEvento = async () => {
      throw errorGoogle(500, { reintentable: true });
    };
    try {
      // 6 intentos: el sexto fallo marca la fila como fallida (§9.3.7).
      for (let intento = 1; intento <= 6; intento += 1) {
        await q(
          driver,
          `update ${SCHEMA}.sincronizaciones_calendario set programada_para = now() - interval '1 s'
            where turno_id = $1 and estado = 'pendiente'`,
          [turnoId],
        );
        await worker.procesarVencidas();
      }
      const fila = (
        await q(
          driver,
          `select estado, intentos, ultimo_error_codigo
             from ${SCHEMA}.sincronizaciones_calendario where turno_id = $1`,
          [turnoId],
        )
      )[0];
      expect(fila.estado).toBe('fallida');
      expect(fila.intentos).toBe(6);
      expect(fila.ultimo_error_codigo).toBe('GOOGLE_500');
      // Auditoría del fallo definitivo con código acotado (§10).
      const aud = await q(
        driver,
        `select accion, detalle from ${SCHEMA}.auditoria
          where accion = 'integracion_calendario.sincronizacion_fallida'`,
      );
      expect(aud).toHaveLength(1);
      expect((aud[0].detalle as { codigo?: string }).codigo).toBe('GOOGLE_500');
      void calId;
    } finally {
      google.insertarEvento = originalInsert;
    }
  });

  it('rotación del refresh token: escritura optimista sube version_secreto (§8.4)', async () => {
    await asegurarDesconectado();
    await conectar();
    const conexion = await conexionVigente();
    google.nuevoRefreshToken = 'rt-rotado-ficticio';
    await reservarTurnoFicticio(driver, PROF_A, '30111012', 15);
    await worker.procesarVencidas();
    const secreto = await runner.runSistema(TENANT_DEMO_ID, (trx) =>
      repo.secretoDeConexion(trx, String(conexion.id)),
    );
    expect(secreto?.versionSecreto).toBe(2);
    const claro = cifrado.descifrar({
      ciphertext: secreto!.refreshTokenCifrado,
      claveDatosEnvuelta: secreto!.claveDatosEnvuelta,
      versionClave: secreto!.versionClave,
      aad: {
        tenantId: TENANT_DEMO_ID,
        userId: secreto!.userId,
        proveedor: 'google',
        tipo: 'refresh_token',
        sujetoTipo: 'conexion',
        sujetoId: String(conexion.id),
      },
    });
    expect(claro).toBe('rt-rotado-ficticio');
  });

  it('turno vigente ya pasado sin espejo no se crea (minimización §9.1)', async () => {
    await asegurarDesconectado();
    await conectar();
    // Insert directo con fin pasado (reservar_turno no permite pasado).
    const paciente = (
      await q(
        driver,
        `insert into ${SCHEMA}.pacientes(tenant_id, documento_tipo, documento_numero, nombre_completo, telefono)
         values ($1,'DNI','30777001','Paciente Ejemplo','+5493884999999') returning id`,
        [TENANT_DEMO_ID],
      )
    )[0];
    const turnoId = (
      await q(
        driver,
        `insert into ${SCHEMA}.turnos(tenant_id, profesional_id, paciente_id, inicio, fin, estado, origen)
         values ($1,$2,$3, now() - interval '2 hours', now() - interval '90 minutes', 'nuevo', 'web')
         returning id`,
        [TENANT_DEMO_ID, PROF_A, paciente.id],
      )
    )[0].id;
    // Aislar: cancelar pendientes de otros turnos para observar solo esta fila.
    await q(
      driver,
      `update ${SCHEMA}.sincronizaciones_calendario set estado = 'cancelada'
        where estado = 'pendiente' and turno_id <> $1`,
      [turnoId],
    );
    google.llamadas = [];
    await worker.procesarVencidas();
    expect(google.llamadas.some((l) => l.metodo === 'events.insert')).toBe(false);
    const fila = (
      await q(
        driver,
        `select estado from ${SCHEMA}.sincronizaciones_calendario where turno_id = $1`,
        [String(turnoId)],
      )
    )[0];
    expect(fila.estado).toBe('enviada'); // confirmada sin llamada a Google
  });

  it('baja del profesional: desconexión best effort automática (§4.6)', async () => {
    await asegurarDesconectado();
    await conectar();
    const conexion = await conexionVigente();
    // Baja del legajo: eliminado lógico del profesional.
    await q(driver, `update ${SCHEMA}.profesionales set eliminado_en = now() where id = $1`, [
      PROF_A,
    ]);
    try {
      await worker.procesarVencidas();
      const c = (
        await q(driver, `select estado from ${SCHEMA}.conexiones_calendario where id = $1`, [
          conexion.id,
        ])
      )[0];
      expect(c.estado).toBe('desconectada');
      await worker.procesarVencidas();
      expect(google.revocados).toContain(REFRESH_MOCK);
    } finally {
      await q(driver, `update ${SCHEMA}.profesionales set eliminado_en = null where id = $1`, [
        PROF_A,
      ]);
    }
  });

  // ── RLS / autorización (§10, §14) ───────────────────────────────────────

  it('profesional A no ve ni opera la conexión de B; B no la ve por HTTP ni por RLS', async () => {
    await asegurarDesconectado();
    await conectar(); // conexión de A
    // B consulta su propio estado: sin_conexion aunque A está conectada.
    const resB = await getConexion('profesional-b').expect(200);
    expect(resB.body.estado).toBe('sin_conexion');
    expect(resB.body.cuentaEmail).toBeNull();
    // B desconecta: 204 idempotente sin tocar la conexión de A.
    await deleteConexion('profesional-b').expect(204);
    expect((await conexionVigente()).estado).toBe('conectada');
  });

  it('el profesional no lee conexiones_calendario_secretos ni por contexto propio (§10)', async () => {
    await asegurarDesconectado();
    await conectar();
    const filas = await runner.runEnTenantId(
      TENANT_DEMO_ID,
      (trx) => trx.query(`select count(*)::int as n from conexiones_calendario_secretos`),
      { userId: USUARIOS_DEV.profesional, roles: ['profesional'], profesionalId: PROF_A },
    );
    expect(filas[0].n).toBe(0);
    // El contexto sistema sí las ve (es quien sincroniza).
    const comoSistema = await runner.runSistema(TENANT_DEMO_ID, (trx) =>
      trx.query(`select count(*)::int as n from conexiones_calendario_secretos`),
    );
    expect((comoSistema[0] as { n: number }).n).toBeGreaterThan(0);
  });

  it('contexto sin rol no lee las tablas internas (§10)', async () => {
    await asegurarDesconectado();
    await conectar();
    for (const tabla of [
      'conexiones_calendario',
      'oauth_inicios_calendario',
      'sincronizaciones_calendario',
      'conexiones_calendario_secretos',
    ]) {
      const filas = await runner.runEnTenantId(
        TENANT_DEMO_ID,
        (trx) => trx.query(`select count(*)::int as n from ${tabla}`),
        { roles: [] },
      );
      expect(filas[0].n).toBe(0);
    }
  });

  it('roles administrativos no acceden al estado de la conexión', async () => {
    await insertarMembresia(driver, {
      tenantId: TENANT_DEMO_ID,
      userId: USUARIOS_DEV['administrador-institucion'],
      rol: 'administrador_institucion',
    });
    await getConexion('administrador-institucion').expect(403);
    await postConexion('administrador-institucion').expect(403);
    await deleteConexion('administrador-institucion').expect(403);
  });

  // ── Privacidad (§12, §14 seguridad) ─────────────────────────────────────

  it('la auditoría de la integración no contiene secretos, state, code, verifier ni email', async () => {
    await asegurarDesconectado();
    await conectar();
    await deleteConexion().expect(204);
    const aud = await q(
      driver,
      `select accion, detalle::text as detalle, diff::text as diff
         from ${SCHEMA}.auditoria where accion like 'integracion_calendario.%'`,
    );
    expect(aud.length).toBeGreaterThan(0);
    const acciones = aud.map((a) => String(a.accion)).sort();
    expect(acciones).toEqual(
      expect.arrayContaining([
        'integracion_calendario.callback',
        'integracion_calendario.desconectar',
        'integracion_calendario.iniciar',
      ]),
    );
    const todo = aud.map((a) => `${a.detalle ?? ''} ${a.diff ?? ''}`).join(' ');
    for (const prohibido of [
      REFRESH_MOCK,
      'at-mock',
      'codigo-ficticio',
      'pro@ejemplo.test',
      'sub-google-ficticio',
      'code_verifier',
      'state_hash',
    ]) {
      expect(todo).not.toContain(prohibido);
    }
    // El detalle auditado es la lista blanca mínima.
    for (const fila of aud) {
      const detalle = JSON.parse(String(fila.detalle)) as Record<string, unknown>;
      expect(Object.keys(detalle)).toEqual(expect.arrayContaining(['proveedor']));
      expect(detalle.proveedor).toBe('google');
    }
  });
});
