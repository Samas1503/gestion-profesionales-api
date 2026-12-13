import './entorno-de-prueba';
import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { crearAppDePrueba } from '../../helpers';
import { PgliteDriver } from '../../../src/database/drivers/pglite.driver';
import {
  huecosLibres,
  PAC_MARTA,
  prepararEscenarioPortalPaciente,
  PROF_ANA,
  SCHEMA_DEMO,
  SLUG,
  TEL_MARTA,
  TENANT_DEMO_ID,
} from './escenario';

const ZONA = 'America/Argentina/Jujuy';

let app: INestApplication;
let driver: PgliteDriver;
let cerrar: () => Promise<void>;
let baseUrl: string;

const urlEventos = (slug: string, profesionalId: string) =>
  `${baseUrl}/v1/publico/${slug}/turnos/disponibilidad/eventos?profesionalId=${profesionalId}`;

/** Fecha local del tenant para un instante (la que emite el evento). */
function fechaLocal(isoInstante: string): string {
  return new Date(isoInstante).toLocaleDateString('en-CA', { timeZone: ZONA });
}

/** Inserta un turno real (el trigger crea la ocupación que el sondeo detecta). */
async function ocuparHueco(hueco: { inicio: string; fin: string }): Promise<void> {
  await driver.consultarComoAdministrador(
    `insert into "${SCHEMA_DEMO}".turnos(
       id, tenant_id, profesional_id, paciente_id, inicio, fin, estado, origen, telefono_contacto
     ) values ($1,$2,$3,$4,$5,$6,'nuevo','admin',$7)`,
    [randomUUID(), TENANT_DEMO_ID, PROF_ANA, PAC_MARTA, hueco.inicio, hueco.fin, TEL_MARTA],
  );
}

type EventoSse = { evento: string; datos: Record<string, unknown> };

/** Acumula el stream y resuelve al primer frame SSE con el tipo pedido (o timeout). */
async function esperarEvento(
  body: ReadableStream<Uint8Array>,
  tipo: string,
  timeoutMs = 8000,
): Promise<EventoSse> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  const vencimiento = Date.now() + timeoutMs;
  try {
    while (Date.now() < vencimiento) {
      const resto = vencimiento - Date.now();
      const { done, value } = await Promise.race([
        reader.read(),
        new Promise<never>((_, rej) => setTimeout(() => rej(new Error('timeout')), resto)),
      ]);
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const frames = buffer.split('\n\n');
      buffer = frames.pop() ?? '';
      for (const frame of frames) {
        const lineaEvento = frame.split('\n').find((l) => l.startsWith('event: '));
        const evento = lineaEvento?.slice('event: '.length).trim();
        const lineasDatos = frame
          .split('\n')
          .filter((l) => l.startsWith('data: '))
          .map((l) => l.slice('data: '.length));
        if (evento === tipo && lineasDatos.length > 0) {
          return { evento, datos: JSON.parse(lineasDatos.join('\n')) as Record<string, unknown> };
        }
      }
    }
  } finally {
    reader.releaseLock();
  }
  throw new Error(`No llegó un evento "${tipo}" en ${timeoutMs}ms`);
}

beforeAll(async () => {
  const { crearBaseDePrueba } = await import('../../helpers');
  const base = await crearBaseDePrueba();
  driver = base.driver;
  await prepararEscenarioPortalPaciente(driver);
  const prueba = await crearAppDePrueba({ driver });
  app = prueba.app;
  cerrar = prueba.cerrar;
  await app.listen(0);
  const address = app.getHttpServer().address() as { port: number };
  baseUrl = `http://127.0.0.1:${address.port}`;
});

afterAll(async () => {
  await cerrar();
});

describe('GET /disponibilidad/eventos (HU-2.20, SSE)', () => {
  it('emite {profesionalId, fecha} cuando cambia la ocupación y cierra limpio', async () => {
    const resp = await fetch(urlEventos(SLUG, PROF_ANA));
    expect(resp.status).toBe(200);
    expect(resp.headers.get('content-type')).toContain('text/event-stream');

    // Baseline del sondeo (150 ms en test): esperar a que arme el estado inicial.
    await new Promise((r) => setTimeout(r, 600));

    const hueco = (await huecosLibres(driver))[8];
    await ocuparHueco(hueco);

    const evento = await esperarEvento(resp.body!, 'ocupacion');
    // Mínimo absoluto: solo profesionalId + fecha, nada de datos personales.
    expect(Object.keys(evento.datos).sort()).toEqual(['fecha', 'profesionalId']);
    expect(evento.datos).toEqual({
      profesionalId: PROF_ANA,
      fecha: fechaLocal(hueco.inicio),
    });

    // Cierre limpio: al cancelar el cuerpo el server desuscribe y limpia timers.
    await resp.body!.cancel();
  });

  it('profesional inexistente, slug inexistente → 404; id no uuid → 400', async () => {
    const inexistente = '31000000-0000-4000-8000-000000009999';
    for (const [url, status] of [
      [urlEventos(SLUG, inexistente), 404],
      [urlEventos('slug-inexistente', PROF_ANA), 404],
      [urlEventos(SLUG, 'no-es-uuid'), 400],
      [`${baseUrl}/v1/publico/${SLUG}/turnos/disponibilidad/eventos`, 400],
    ] as const) {
      const resp = await fetch(url);
      expect(resp.status).toBe(status);
      await resp.body?.cancel();
    }
  });
});
