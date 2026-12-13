import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { createHash, createHmac } from 'node:crypto';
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
import { PROVEEDOR_MENSAJERIA } from '../../../src/modules/notificaciones/providers/mensajeria-provider';
import { ErrorMensajeria } from '../../../src/modules/notificaciones/providers/mensajeria-provider';
import { NotificacionesWorkerService } from '../../../src/modules/notificaciones/services/notificaciones-worker.service';
import { proveedorMensajeriaFactory } from '../../../src/modules/notificaciones/notificaciones.module';
import { DevAuthDriver } from '../../../src/modules/auth/drivers/dev-auth.driver';
import {
  crearBaseDePrueba,
  insertarMembresia,
  insertarTenantFicticio,
} from '../../helpers/base-de-prueba';
import { secretoAleatorio } from '../../helpers/secretos-de-prueba';

// ConfigModule.forRoot captura process.env al evaluar el decorator de
// AppModule: el env META se fija ANTES de importar app.module (dinámico en
// beforeAll). Ni app-de-prueba ni token-dev se importan acá: ambos jalaban
// AppModule a tiempo de carga del archivo y congelaban la config sin Meta.
const SECRETO = secretoAleatorio();

function tokenPropio(clave: ClaveUsuarioDev): string {
  return new DevAuthDriver(SECRETO, 'test').firmar(USUARIOS_DEV[clave]);
}

const SCHEMA_A = nombreSchemaTenant(TENANT_DEMO_ID, TENANT_DEMO_SLUG);
const APP_SECRET = 'app-secret-de-prueba';
const VERIFY_TOKEN = 'verify-de-prueba';
const TELEFONO = '+5493884000000';
const TELEFONO_META = '5493884000000'; // Meta envía `from` sin '+'.
const PROF_A = '30000000-0000-4000-8000-0000000000a1';
const PROF_B = '30000000-0000-4000-8000-0000000000b1';

/** Provider de prueba: captura envíos y puede fallar clasificado. */
class ProviderDePrueba {
  readonly nombre = 'meta' as const;
  readonly enviados: {
    tipo: string;
    destino: string;
    texto: string;
    botones?: { id: string; titulo: string }[];
  }[] = [];
  fallar: 'red' | 'definitivo' | null = null;

  async enviarTexto(destino: string, texto: string) {
    return this.enviar('texto', destino, texto);
  }
  async enviarBotones(destino: string, texto: string, botones: { id: string; titulo: string }[]) {
    return this.enviar('botones', destino, texto, botones);
  }
  private async enviar(
    tipo: string,
    destino: string,
    texto: string,
    botones?: { id: string; titulo: string }[],
  ) {
    if (this.fallar === 'red') throw new ErrorMensajeria('red', true, 'META_RED');
    if (this.fallar === 'definitivo')
      throw new ErrorMensajeria('plantilla', false, 'META_400_131030');
    this.enviados.push({ tipo, destino, texto, botones });
    return { proveedorMensajeId: `wamid-${this.enviados.length}` };
  }
}

function sha256(v: string): string {
  return createHash('sha256').update(v).digest('hex');
}

function firma(cuerpo: Buffer): string {
  return `sha256=${createHmac('sha256', APP_SECRET).update(cuerpo).digest('hex')}`;
}

function eventoTexto(eventoId: string, texto: string, desde = TELEFONO_META): string {
  return JSON.stringify({
    object: 'whatsapp_business_account',
    entry: [
      {
        id: 'WABA-1',
        changes: [
          {
            field: 'messages',
            value: {
              messaging_product: 'whatsapp',
              messages: [
                {
                  id: eventoId,
                  from: desde,
                  timestamp: '1734000000',
                  type: 'text',
                  text: { body: texto },
                },
              ],
            },
          },
        ],
      },
    ],
  });
}

function eventoBoton(eventoId: string, payload: string, desde = TELEFONO_META): string {
  return JSON.stringify({
    object: 'whatsapp_business_account',
    entry: [
      {
        id: 'WABA-1',
        changes: [
          {
            field: 'messages',
            value: {
              messaging_product: 'whatsapp',
              messages: [
                {
                  id: eventoId,
                  from: desde,
                  timestamp: '1734000000',
                  type: 'button',
                  button: { payload, text: 'Confirmo' },
                },
              ],
            },
          },
        ],
      },
    ],
  });
}

function postWebhook(app: INestApplication, cuerpo: string, conFirma = true): request.Test {
  const crudo = Buffer.from(cuerpo, 'utf8');
  let req = request(app.getHttpServer())
    .post(`/v1/webhooks/whatsapp/${TENANT_DEMO_SLUG}`)
    .set('Content-Type', 'application/json');
  if (conFirma) req = req.set('X-Hub-Signature-256', firma(crudo));
  // `.send(string)` envía los bytes tal cual; un Buffer saldría serializado
  // como `{"type":"Buffer","data":[...]}` y rompería la firma.
  return req.send(cuerpo);
}

async function q(
  driver: PgliteDriver,
  sql: string,
  params: unknown[] = [],
): Promise<Record<string, unknown>[]> {
  return (await driver.consultarComoAdministrador(sql, params)) as Record<string, unknown>[];
}

/** Respuestas del chatbot encoladas a un teléfono, en orden de inserción. */
async function textosEncolados(driver: PgliteDriver, telefono = TELEFONO): Promise<string[]> {
  const filas = await q(
    driver,
    `select payload->>'texto' as texto from ${SCHEMA_A}.notificaciones
      where plantilla = 'chatbot' and destino = $1 order by created_at, id`,
    [telefono],
  );
  return filas.map((f) => String(f.texto));
}

async function ultimoTextoEncolado(driver: PgliteDriver, telefono = TELEFONO): Promise<string> {
  const textos = await textosEncolados(driver, telefono);
  return textos[textos.length - 1] ?? '';
}

/**
 * Turno ficticio a nombre del número del webhook, para el día siguiente a las
 * 10:00 + `horaOffset` horas. `documento` y hora varían por test: el tope de
 * turnos activos por documento (RN-2.8) y la exclusión anti-solape de
 * `ocupaciones_agenda` agruparían fixtures iguales.
 */
async function reservarTurnoFicticio(
  driver: PgliteDriver,
  profesionalId = PROF_A,
  telefono = TELEFONO,
  documento = '30123456',
  horaOffset = 0,
): Promise<string> {
  const filas = await q(
    driver,
    `select ${SCHEMA_A}.reservar_turno($1,'DNI',$2,'Paciente Ejemplo',$3,
       ((current_date + 1) + interval '10 hours' + ($4 || ' hours')::interval) AT TIME ZONE 'America/Argentina/Jujuy',
       ((current_date + 1) + interval '10 hours 30 minutes' + ($4 || ' hours')::interval) AT TIME ZONE 'America/Argentina/Jujuy',
       'web', now() - interval '1 hour', null) as id`,
    [profesionalId, documento, telefono, horaOffset],
  );
  return String(filas[0].id);
}

describe('Frente B — webhook, worker y chatbot de WhatsApp', () => {
  let app: INestApplication;
  let driver: PgliteDriver;
  let provider: ProviderDePrueba;
  let cerrar: () => Promise<void>;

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
      userId: USUARIOS_DEV.secretaria,
      rol: 'secretaria',
    });
    // Dos profesionales: A ligado al usuario dev, B sin usuario (notificaciones ajenas).
    for (const [id, userId, nombre, matricula] of [
      [PROF_A, USUARIOS_DEV.profesional, 'Ana Ejemplo', 'MP-TEST-A'],
      [PROF_B, null, 'Bruno Ejemplo', 'MP-TEST-B'],
    ] as const) {
      await q(
        driver,
        `insert into ${SCHEMA_A}.profesionales(
           id, tenant_id, user_id, nombre_completo, matricula, estado_habilitacion, datos,
           nombre, apellido, fecha_alta_matricula, especialidades, lugar_atencion
         ) values ($1,$2,$3,$4,$5,'habilitado','{}'::jsonb,$6,'Ejemplo','2020-01-15','{"Podología"}','Consultorio')`,
        [id, TENANT_DEMO_ID, userId, nombre, matricula, nombre.split(' ')[0]],
      );
      // Franjas 8:00–20:00 de 30 min todos los días (ventana completa del chatbot).
      for (let d = 1; d <= 7; d++) {
        await q(
          driver,
          `insert into ${SCHEMA_A}.horarios(tenant_id, profesional_id, dia_semana, hora_inicio_min, hora_fin_min, duracion_turno_minutos)
           values ($1,$2,$3,480,1200,30)`,
          [TENANT_DEMO_ID, id, d],
        );
      }
    }

    const anterior = { ...process.env };
    process.env.NODE_ENV = 'test';
    process.env.DB_DRIVER = 'pglite';
    process.env.PGLITE_DATA_DIR = 'memory://';
    process.env.AUTH_DRIVER = 'dev';
    process.env.DEV_AUTH_SECRET = SECRETO;
    process.env.CURSOR_SECRET = SECRETO;
    process.env.META_WHATSAPP_TOKEN = 'token-ficticio';
    process.env.META_WHATSAPP_PHONE_NUMBER_ID = '123456789';
    process.env.META_WHATSAPP_VERIFY_TOKEN = VERIFY_TOKEN;
    process.env.META_WHATSAPP_APP_SECRET = APP_SECRET;
    for (const k of [
      'THROTTLE_GLOBAL_POR_MINUTO',
      'THROTTLE_WEBHOOK_POR_MINUTO',
      'THROTTLE_AUTH_POR_MINUTO',
    ])
      process.env[k] = '100000';

    provider = new ProviderDePrueba();
    const { AppModule } = await import('../../../src/app.module');
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(DB_DRIVER)
      .useValue(driver)
      .overrideProvider(PROVEEDOR_MENSAJERIA)
      .useValue(provider)
      .compile();
    const instancia = moduleRef.createNestApplication({ rawBody: true });
    configureApp(instancia);
    await instancia.init();
    app = instancia;
    cerrar = async () => {
      await instancia.close();
      await base.cerrar();
      for (const clave of Object.keys(process.env))
        if (!(clave in anterior)) delete process.env[clave];
      Object.assign(process.env, anterior);
    };
  }, 120000);

  afterAll(async () => {
    await cerrar();
  });

  // ── Handshake y firma (RN-2.16) ─────────────────────────────────────────

  it('GET handshake: verify_token correcto devuelve el challenge', async () => {
    const res = await request(app.getHttpServer())
      .get(`/v1/webhooks/whatsapp/${TENANT_DEMO_SLUG}`)
      .query({
        'hub.mode': 'subscribe',
        'hub.verify_token': VERIFY_TOKEN,
        'hub.challenge': 'CH-12345',
      })
      .expect(200);
    expect(res.text).toBe('CH-12345');
  });

  it('GET handshake: verify_token incorrecto responde 403', async () => {
    await request(app.getHttpServer())
      .get(`/v1/webhooks/whatsapp/${TENANT_DEMO_SLUG}`)
      .query({ 'hub.mode': 'subscribe', 'hub.verify_token': 'otro', 'hub.challenge': 'CH' })
      .expect(403);
  });

  it('POST con firma inválida responde 401 sin tocar la base', async () => {
    const antes = await q(driver, `select count(*)::int as n from ${SCHEMA_A}.webhook_eventos`);
    await request(app.getHttpServer())
      .post(`/v1/webhooks/whatsapp/${TENANT_DEMO_SLUG}`)
      .set('Content-Type', 'application/json')
      .set('X-Hub-Signature-256', 'sha256=deadbeef'.padEnd(71, '0'))
      .send(eventoTexto('wamid.bad1', 'hola'))
      .expect(401);
    const despues = await q(driver, `select count(*)::int as n from ${SCHEMA_A}.webhook_eventos`);
    expect(despues[0].n).toBe(antes[0].n);
  });

  it('POST sin cabecera de firma responde 401', async () => {
    await postWebhook(app, eventoTexto('wamid.bad2', 'hola'), false).expect(401);
  });

  it('POST con firma válida y evento repetido es idempotente (RN-2.17)', async () => {
    const cuerpo = eventoTexto('wamid.dup1', 'hola');
    await postWebhook(app, cuerpo).expect(200);
    await postWebhook(app, cuerpo).expect(200);
    await postWebhook(app, cuerpo).expect(200);
    const eventos = await q(
      driver,
      `select count(*)::int as n from ${SCHEMA_A}.webhook_eventos where evento_id = 'wa:wamid.dup1'`,
    );
    expect(eventos[0].n).toBe(1);
    // Solo una respuesta de chatbot encolada para el teléfono.
    const textos = await textosEncolados(driver);
    expect(textos.filter((t) => t.includes('Hola')).length).toBe(1);
  });

  // ── Recordatorio con tokens + botón Confirmo (HU-2.10, HU-2.11) ─────────

  it('el worker envía el recordatorio con botones y guarda solo SHA-256 de los tokens', async () => {
    const turnoId = await reservarTurnoFicticio(driver);
    // reservar_turno ya encoló recordatorio_24h vencido (programada_para = ahora-1h).
    const worker = app.get(NotificacionesWorkerService);
    provider.enviados.length = 0;
    await worker.procesarVencidas();

    const envio = provider.enviados.find((e) => e.destino === TELEFONO && e.tipo === 'botones')!;
    expect(envio).toBeDefined();
    expect(envio.botones?.map((b) => b.titulo)).toEqual(['Confirmo', 'Reprogramar']);
    expect(envio.texto).toContain('http://localhost:3000/turnos/accion/');

    const notif = await q(
      driver,
      `select estado, enviada_en is not null as con_fecha from ${SCHEMA_A}.notificaciones where turno_id = $1`,
      [turnoId],
    );
    expect(notif[0].estado).toBe('enviada');
    expect(notif[0].con_fecha).toBe(true);

    const acciones = await q(
      driver,
      `select accion, expira_en, usado_en from ${SCHEMA_A}.acciones_turno where turno_id = $1 order by accion`,
      [turnoId],
    );
    expect(acciones.map((a) => a.accion)).toEqual(['confirmar', 'reprogramar']);
    // Solo el hash: el token claro del botón resuelve al hash persistido.
    const hashes = await q(
      driver,
      `select token_hash from ${SCHEMA_A}.acciones_turno where turno_id = $1 and accion = 'confirmar'`,
      [turnoId],
    );
    const tokenConfirmar = envio.botones![0].id;
    expect(String(hashes[0].token_hash)).toBe(sha256(tokenConfirmar));
    expect(envio.texto).toContain(`/turnos/accion/${tokenConfirmar}`);
  });

  it('botón Confirmo confirma el turno una sola vez (idempotente) y responde por WhatsApp', async () => {
    const turnoId = await reservarTurnoFicticio(driver, PROF_A, '+5493884111111', '30111111', 1);
    const worker = app.get(NotificacionesWorkerService);
    provider.enviados.length = 0;
    await worker.procesarVencidas();
    const envio = provider.enviados.find((e) => e.destino === '+5493884111111')!;
    const tokenConfirmar = envio.botones![0].id;

    // El botón lo toca el paciente desde su propio número (HU-2.11).
    await postWebhook(app, eventoBoton('wamid.cf1', tokenConfirmar, '5493884111111')).expect(200);
    const turno = await q(driver, `select estado from ${SCHEMA_A}.turnos where id = $1`, [turnoId]);
    expect(turno[0].estado).toBe('confirmado');
    const acc = await q(
      driver,
      `select usado_en from ${SCHEMA_A}.acciones_turno where token_hash = $1`,
      [sha256(tokenConfirmar)],
    );
    expect(acc[0].usado_en).not.toBeNull();
    // Confirmación auditada como actor sistema (RN-2.20).
    const aud = await q(
      driver,
      `select accion, actor_roles from ${SCHEMA_A}.auditoria where recurso_id = $1 and accion = 'turno.confirmar'`,
      [turnoId],
    );
    expect(aud).toHaveLength(1);
    expect(String(aud[0].actor_roles)).toContain('sistema');
    const usadoEn = String(acc[0].usado_en);

    // Repetición del mismo token: 200 sin efectos (HU-2.11).
    await postWebhook(app, eventoBoton('wamid.cf2', tokenConfirmar, '5493884111111')).expect(200);
    const acc2 = await q(
      driver,
      `select usado_en from ${SCHEMA_A}.acciones_turno where token_hash = $1`,
      [sha256(tokenConfirmar)],
    );
    expect(String(acc2[0].usado_en)).toBe(usadoEn);
    // Respuesta «confirmado» encolada al teléfono, una sola vez.
    const textos = await textosEncolados(driver, '+5493884111111');
    expect(textos.filter((t) => t.includes('confirmado')).length).toBe(1);
  });

  it('token ajeno/inexistente en el botón: 200 sin efectos (HU-2.11)', async () => {
    const nTurnos = (await q(driver, `select count(*)::int as n from ${SCHEMA_A}.turnos`))[0].n;
    const nAcciones = (
      await q(driver, `select count(*)::int as n from ${SCHEMA_A}.acciones_turno`)
    )[0].n;
    await postWebhook(app, eventoBoton('wamid.cf9', 'token-inventado-cualquiera')).expect(200);
    expect((await q(driver, `select count(*)::int as n from ${SCHEMA_A}.turnos`))[0].n).toBe(
      nTurnos,
    );
    expect(
      (await q(driver, `select count(*)::int as n from ${SCHEMA_A}.acciones_turno`))[0].n,
    ).toBe(nAcciones);
  });

  // ── Reintentos del worker (RN-2.15) ─────────────────────────────────────

  it('reintentos 5 m / 30 m / 2 h y fallida al agotar (RN-2.15)', async () => {
    const notifId = (
      await q(
        driver,
        `select ${SCHEMA_A}.encolar_notificacion(null,'whatsapp','chatbot',$1,'{"texto":"prueba"}'::jsonb,now()) as id`,
        ['+5493884222222'],
      )
    )[0].id;
    const worker = app.get(NotificacionesWorkerService);
    provider.fallar = 'red';

    const esperas = [5, 30, 120]; // minutos esperados tras cada intento.
    for (const minutos of esperas) {
      await q(
        driver,
        `update ${SCHEMA_A}.notificaciones set programada_para = now() - interval '1 s' where id = $1`,
        [notifId],
      );
      provider.enviados.length = 0;
      await worker.procesarVencidas();
      const n = (
        await q(
          driver,
          `select intentos, estado,
                extract(epoch from (programada_para - now()))::float as restante_s
           from ${SCHEMA_A}.notificaciones where id = $1`,
          [notifId],
        )
      )[0];
      expect(n.estado).toBe('pendiente');
      // La espera crece según el intento: 5 min, 30 min, 2 h (tolerancia 90 s).
      expect(Math.abs(Number(n.restante_s) - minutos * 60)).toBeLessThan(90);
    }
    // Cuarto intento: ya no reprograma → fallida con código sin datos personales.
    await q(
      driver,
      `update ${SCHEMA_A}.notificaciones set programada_para = now() - interval '1 s' where id = $1`,
      [notifId],
    );
    await worker.procesarVencidas();
    const n = (
      await q(
        driver,
        `select intentos, estado, ultimo_error_codigo from ${SCHEMA_A}.notificaciones where id = $1`,
        [notifId],
      )
    )[0];
    expect(n.estado).toBe('fallida');
    expect(n.intentos).toBe(4); // 1 inicial + 3 reintentos
    expect(n.ultimo_error_codigo).toBe('META_RED');
    provider.fallar = null;
  });

  it('error definitivo de plantilla marca fallida sin reintentar', async () => {
    const notifId = (
      await q(
        driver,
        `select ${SCHEMA_A}.encolar_notificacion(null,'whatsapp','chatbot',$1,'{"texto":"x"}'::jsonb,now()) as id`,
        ['+5493884333333'],
      )
    )[0].id;
    provider.fallar = 'definitivo';
    await app.get(NotificacionesWorkerService).procesarVencidas();
    provider.fallar = null;
    const n = (
      await q(
        driver,
        `select estado, intentos, ultimo_error_codigo from ${SCHEMA_A}.notificaciones where id = $1`,
        [notifId],
      )
    )[0];
    expect(n.estado).toBe('fallida');
    expect(n.intentos).toBe(1); // definitivo: un solo intento, sin espera
    expect(n.ultimo_error_codigo).toBe('META_400_131030');
  });

  it('recordatorio de turno ya pasado queda fallida TURNO_NO_VIGENTE sin enviar', async () => {
    // Turno insertado directamente con fin en el pasado (reservar_turno no lo permite).
    const paciente = (
      await q(
        driver,
        `insert into ${SCHEMA_A}.pacientes(tenant_id, documento_tipo, documento_numero, nombre_completo, telefono)
       values ($1,'DNI','30999999','Pasado Ejemplo',$2) returning id`,
        [TENANT_DEMO_ID, TELEFONO],
      )
    )[0].id;
    const turnoId = (
      await q(
        driver,
        `insert into ${SCHEMA_A}.turnos(tenant_id, profesional_id, paciente_id, inicio, fin, estado, origen, telefono_contacto)
       values ($1,$2,$3, now() - interval '3 hours', now() - interval '2 hours 30 minutes','nuevo','web',$4) returning id`,
        [TENANT_DEMO_ID, PROF_A, paciente, TELEFONO],
      )
    )[0].id;
    await q(
      driver,
      `select ${SCHEMA_A}.encolar_notificacion($1,'whatsapp','recordatorio_24h',$2,null,now() - interval '1 s')`,
      [turnoId, TELEFONO],
    );
    provider.enviados.length = 0;
    await app.get(NotificacionesWorkerService).procesarVencidas();
    expect(
      provider.enviados.find((e) => e.destino === TELEFONO && e.tipo === 'botones'),
    ).toBeUndefined();
    const n = (
      await q(
        driver,
        `select estado, ultimo_error_codigo from ${SCHEMA_A}.notificaciones where turno_id = $1`,
        [turnoId],
      )
    )[0];
    expect(n.estado).toBe('fallida');
    expect(n.ultimo_error_codigo).toBe('TURNO_NO_VIGENTE');
  });

  it('OTP encolado sale como texto con el código (flujo del portal)', async () => {
    await q(
      driver,
      `select ${SCHEMA_A}.encolar_notificacion(null,'whatsapp','otp_paciente',$1,$2::jsonb,now())`,
      ['+5493884444444', JSON.stringify({ codigo: '847211' })],
    );
    provider.enviados.length = 0;
    await app.get(NotificacionesWorkerService).procesarVencidas();
    const envio = provider.enviados.find((e) => e.destino === '+5493884444444');
    expect(envio?.tipo).toBe('texto');
    expect(envio?.texto).toContain('847211');
  });

  // ── Chatbot punta a punta (HU-2.20, RN-2.31) ────────────────────────────

  it('chatbot: documento → profesional → día → hueco → confirmación crea el turno whatsapp', async () => {
    const tel = '+5493884555555';
    const telMeta = '5493884555555';
    let seq = 0;
    const enviar = (texto: string) =>
      postWebhook(app, eventoTexto(`wamid.bot${seq++}`, texto, telMeta)).expect(200);

    await enviar('hola');
    expect(await ultimoTextoEncolado(driver, tel)).toContain('Hola');

    await enviar('30777777');
    const conProfesionales = await ultimoTextoEncolado(driver, tel);
    expect(conProfesionales).toContain('1. Ana Ejemplo');
    expect(conProfesionales).toContain('2. Bruno Ejemplo');

    await enviar('1'); // profesional
    expect(await ultimoTextoEncolado(driver, tel)).toMatch(/día|dia/i);

    await enviar('1'); // día
    expect(await ultimoTextoEncolado(driver, tel)).toMatch(/\d{1,2}:\d{2}/);

    await enviar('1'); // hueco
    expect(await ultimoTextoEncolado(driver, tel)).toContain('confirmar');

    await enviar('1'); // confirmación
    const turnos = await q(
      driver,
      `select origen, telefono_contacto, estado from ${SCHEMA_A}.turnos
        where telefono_contacto = $1 and estado <> 'cancelado' order by created_at desc limit 1`,
      [tel],
    );
    expect(turnos).toHaveLength(1);
    expect(turnos[0].origen).toBe('whatsapp');
    expect(turnos[0].telefono_contacto).toBe(tel);
    expect(await ultimoTextoEncolado(driver, tel)).toContain('reservado');
    // La conversación terminó: no queda fila abierta.
    const conv = await q(
      driver,
      `select count(*)::int as n from ${SCHEMA_A}.conversaciones_chatbot where telefono = $1`,
      [tel],
    );
    expect(conv[0].n).toBe(0);
  });

  it('chatbot: «cancelar» abandona el flujo en cualquier paso', async () => {
    const tel = '+5493884666666';
    const telMeta = '5493884666666';
    let seq = 0;
    const enviar = (texto: string) =>
      postWebhook(app, eventoTexto(`wamid.bc${seq++}`, texto, telMeta)).expect(200);

    await enviar('hola');
    await enviar('30123456');
    await enviar('cancelar');
    expect(await ultimoTextoEncolado(driver, tel)).toContain('sin hacer cambios');
    const conv = await q(
      driver,
      `select count(*)::int as n from ${SCHEMA_A}.conversaciones_chatbot where telefono = $1`,
      [tel],
    );
    expect(conv[0].n).toBe(0);
    // Sin turno creado para ese número.
    const turnos = await q(
      driver,
      `select count(*)::int as n from ${SCHEMA_A}.turnos where telefono_contacto = $1`,
      [tel],
    );
    expect(turnos[0].n).toBe(0);
  });

  it('«mis turnos» y «cancelar N» gestionan los turnos del número', async () => {
    const tel = '+5493884777777';
    const turnoId = await reservarTurnoFicticio(driver, PROF_A, tel, '30333333', 2);
    let seq = 0;
    const enviar = (texto: string) =>
      postWebhook(app, eventoTexto(`wamid.mg${seq++}`, texto, '5493884777777')).expect(200);

    await enviar('mis turnos');
    const lista = await ultimoTextoEncolado(driver, tel);
    expect(lista).toContain('1.');
    expect(lista).toContain('Ana Ejemplo');

    await enviar('cancelar 1');
    const turno = await q(driver, `select estado from ${SCHEMA_A}.turnos where id = $1`, [turnoId]);
    expect(turno[0].estado).toBe('cancelado');
    expect(await ultimoTextoEncolado(driver, tel)).toContain('cancelado');
  });

  it('botón Reprogramar del recordatorio mueve el turno tras confirmar el hueco', async () => {
    const tel = '+5493884888888';
    const turnoId = await reservarTurnoFicticio(driver, PROF_A, tel, '30444444', 3);
    const antes = (
      await q(driver, `select inicio from ${SCHEMA_A}.turnos where id = $1`, [turnoId])
    )[0].inicio;

    const worker = app.get(NotificacionesWorkerService);
    provider.enviados.length = 0;
    await worker.procesarVencidas();
    const envio = provider.enviados.find((e) => e.destino === tel)!;
    const tokenReprogramar = envio.botones![1].id;

    let seq = 0;
    const enviar = (texto: string) =>
      postWebhook(app, eventoTexto(`wamid.rp${seq++}`, texto, '5493884888888')).expect(200);

    await postWebhook(app, eventoBoton('wamid.rpb', tokenReprogramar, '5493884888888')).expect(200);
    expect(await ultimoTextoEncolado(driver, tel)).toContain('nuevo día');

    await enviar('1'); // día
    await enviar('1'); // hueco
    await enviar('1'); // confirmar
    const turno = await q(driver, `select inicio, estado from ${SCHEMA_A}.turnos where id = $1`, [
      turnoId,
    ]);
    expect(String(turno[0].inicio)).not.toBe(String(antes));
    expect(['nuevo', 'reservado', 'confirmado']).toContain(turno[0].estado);
    const acc = await q(
      driver,
      `select usado_en from ${SCHEMA_A}.acciones_turno where token_hash = $1`,
      [sha256(tokenReprogramar)],
    );
    expect(acc[0].usado_en).not.toBeNull();
    // Reuso del token ya consumido: 200 sin otro movimiento.
    const inicioAhora = String(turno[0].inicio);
    await postWebhook(app, eventoBoton('wamid.rpb2', tokenReprogramar, '5493884888888')).expect(
      200,
    );
    const turno2 = await q(driver, `select inicio from ${SCHEMA_A}.turnos where id = $1`, [
      turnoId,
    ]);
    expect(String(turno2[0].inicio)).toBe(inicioAhora);
  });

  // ── GET /v1/notificaciones (DTO Notificacion, profesional propio) ───────

  it('GET /v1/notificaciones: profesional solo ve las de sus turnos; secretaria 403; sin token 401', async () => {
    // Notificaciones ligadas a un turno de A (propias) y a uno de B (ajenas).
    const tA = await reservarTurnoFicticio(driver, PROF_A, '+5493884999001', '30555555', 4);
    const tB = await reservarTurnoFicticio(driver, PROF_B, '+5493884999002', '30666666', 4);
    const nA = (
      await q(
        driver,
        `select count(*)::int as n from ${SCHEMA_A}.notificaciones where turno_id = $1`,
        [tA],
      )
    )[0].n;
    const nB = (
      await q(
        driver,
        `select count(*)::int as n from ${SCHEMA_A}.notificaciones where turno_id = $1`,
        [tB],
      )
    )[0].n;
    expect(nA).toBeGreaterThan(0);
    expect(nB).toBeGreaterThan(0);

    await request(app.getHttpServer()).get('/v1/notificaciones').expect(401);
    await request(app.getHttpServer())
      .get('/v1/notificaciones')
      .set('Authorization', `Bearer ${tokenPropio('secretaria')}`)
      .expect(403);

    const res = await request(app.getHttpServer())
      .get('/v1/notificaciones?limite=100')
      .set('Authorization', `Bearer ${tokenPropio('profesional')}`)
      .expect(200);
    const ids = res.body.datos.map((d: { turnoId: string | null }) => d.turnoId);
    // Solo las de sus turnos (A), nunca las de B ni las sin turno. Tests
    // anteriores de la suite ya crearon otros turnos de A: la regla es que
    // todo turnoId listado sea de un turno de A.
    const turnosDeA = new Set(
      (
        await q(driver, `select id from ${SCHEMA_A}.turnos where profesional_id = $1`, [PROF_A])
      ).map((r) => String(r.id)),
    );
    expect(ids).toContain(tA);
    expect(ids).not.toContain(tB);
    expect(ids.every((id: string | null) => id !== null && turnosDeA.has(id))).toBe(true);
    for (const d of res.body.datos) {
      expect(d).toHaveProperty('id');
      expect(d).toHaveProperty('plantilla');
      expect(d).toHaveProperty('programadaPara');
      expect(d).toHaveProperty('estado');
      expect(d).toHaveProperty('intentos');
      expect(d).toHaveProperty('enviadaEn');
      expect(d).toHaveProperty('ultimoErrorCodigo');
      expect(d).not.toHaveProperty('destino');
      expect(d).not.toHaveProperty('payload');
    }
  });

  // ── Wiring del provider ─────────────────────────────────────────────────

  it('factory: con credenciales Meta completas elige meta; sin ellas, simulado', () => {
    const conMeta = { obtener: () => ({ metaWhatsappToken: 't', metaWhatsappPhoneNumberId: 'p' }) };
    const sinMeta = { obtener: () => ({}) };
    expect(proveedorMensajeriaFactory(conMeta as never).nombre).toBe('meta');
    expect(proveedorMensajeriaFactory(sinMeta as never).nombre).toBe('simulado');
  });
});
