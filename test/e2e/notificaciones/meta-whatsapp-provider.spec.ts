import { ErrorMensajeria } from '../../../src/modules/notificaciones/providers/mensajeria-provider';
import { MetaWhatsAppProvider } from '../../../src/modules/notificaciones/providers/meta-whatsapp.provider';
import { WhatsappSimuladoProvider } from '../../../src/modules/notificaciones/providers/whatsapp-simulado.provider';

/** Configuración mínima: solo los campos Meta que el provider lee. */
const configConCredenciales = {
  obtener: () => ({
    metaWhatsappToken: 'token-de-prueba',
    metaWhatsappPhoneNumberId: '123456789',
  }),
} as never;

function respuestaMeta(status: number, cuerpo: unknown = {}): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(cuerpo),
  } as Response;
}

describe('MetaWhatsAppProvider — clasificación de errores (RN-2.15)', () => {
  const fetchReal = global.fetch;
  afterEach(() => {
    global.fetch = fetchReal;
    jest.restoreAllMocks();
  });

  it('envía texto al endpoint del phone number id, número sin "+"', async () => {
    const llamadas: { url: string; init: RequestInit }[] = [];
    global.fetch = ((url: string, init: RequestInit) => {
      llamadas.push({ url, init });
      return Promise.resolve(respuestaMeta(200, { messages: [{ id: 'wamid.1' }] }));
    }) as typeof fetch;
    const p = new MetaWhatsAppProvider(configConCredenciales);
    const r = await p.enviarTexto('+5493884000000', 'hola');
    expect(r.proveedorMensajeId).toBe('wamid.1');
    expect(llamadas[0].url).toBe('https://graph.facebook.com/v21.0/123456789/messages');
    const body = JSON.parse(String(llamadas[0].init.body));
    expect(body.to).toBe('5493884000000');
    expect(body.type).toBe('text');
    expect(
      String(
        llamadas[0].init.headers &&
          (llamadas[0].init.headers as Record<string, string>).Authorization,
      ),
    ).toContain('Bearer');
  });

  it('los botones viajan como interactive/button con id y título', async () => {
    let body: Record<string, unknown> = {};
    global.fetch = ((_u: string, init: RequestInit) => {
      body = JSON.parse(String(init.body));
      return Promise.resolve(respuestaMeta(200, { messages: [{ id: 'wamid.2' }] }));
    }) as typeof fetch;
    const p = new MetaWhatsAppProvider(configConCredenciales);
    await p.enviarBotones('+5493884000000', 'recordatorio', [
      { id: 'tok-abc', titulo: 'Confirmo' },
      { id: 'tok-def', titulo: 'Reprogramar' },
    ]);
    expect(body.type).toBe('interactive');
    const botones = (
      body.interactive as { action: { buttons: { reply: { id: string; title: string } }[] } }
    ).action.buttons;
    expect(botones.map((b) => b.reply.id)).toEqual(['tok-abc', 'tok-def']);
    expect(botones[0].reply.title).toBe('Confirmo');
  });

  it('rechaza más de 3 botones (límite de Meta)', async () => {
    const p = new MetaWhatsAppProvider(configConCredenciales);
    await expect(
      p.enviarBotones('+5491', 'x', [
        { id: 'a', titulo: 'a' },
        { id: 'b', titulo: 'b' },
        { id: 'c', titulo: 'c' },
        { id: 'd', titulo: 'd' },
      ]),
    ).rejects.toThrow(/1 y 3 botones/);
  });

  it.each([400, 401, 404, 403])(
    'status %i → error definitivo (no reintenta: plantilla/destino/credencial)',
    async (status) => {
      global.fetch = (() =>
        Promise.resolve(respuestaMeta(status, { error: { code: 131030 } }))) as typeof fetch;
      const p = new MetaWhatsAppProvider(configConCredenciales);
      try {
        await p.enviarTexto('+5491', 'x');
        throw new Error('debió fallar');
      } catch (e) {
        const err = e as ErrorMensajeria;
        expect(err).toBeInstanceOf(ErrorMensajeria);
        expect(err.reintentable).toBe(false);
        expect(err.codigo).toBe(`META_${status}_131030`);
      }
    },
  );

  it.each([429, 500, 502])('status %i → reintentable', async (status) => {
    global.fetch = (() => Promise.resolve(respuestaMeta(status))) as typeof fetch;
    const p = new MetaWhatsAppProvider(configConCredenciales);
    await expect(p.enviarTexto('+5491', 'x')).rejects.toMatchObject({
      reintentable: true,
      codigo: `META_${status}`,
    });
  });

  it('error de red → META_RED reintentable', async () => {
    global.fetch = (() => Promise.reject(new TypeError('fetch failed'))) as typeof fetch;
    const p = new MetaWhatsAppProvider(configConCredenciales);
    await expect(p.enviarTexto('+5491', 'x')).rejects.toMatchObject({
      reintentable: true,
      codigo: 'META_RED',
    });
  });

  it('abort por timeout → META_TIMEOUT reintentable', async () => {
    global.fetch = (() =>
      Promise.reject(Object.assign(new Error('aborted'), { name: 'AbortError' }))) as typeof fetch;
    const p = new MetaWhatsAppProvider(configConCredenciales);
    await expect(p.enviarTexto('+5491', 'x')).rejects.toMatchObject({
      reintentable: true,
      codigo: 'META_TIMEOUT',
    });
  });

  it('sin credenciales configuradas → error de cableado (no de envío)', async () => {
    const p = new MetaWhatsAppProvider({ obtener: () => ({}) } as never);
    await expect(p.enviarTexto('+5491', 'x')).rejects.toThrow(/sin credenciales/);
  });
});

describe('WhatsappSimuladoProvider — modo simulado (PA-2.6)', () => {
  it('registra el envío y lo reporta exitoso sin llamar a la red', async () => {
    const llamadas: unknown[] = [];
    const fetchReal = global.fetch;
    global.fetch = ((...a: unknown[]) => {
      llamadas.push(a);
      return Promise.resolve(respuestaMeta(200));
    }) as typeof fetch;
    try {
      const p = new WhatsappSimuladoProvider();
      const r = await p.enviarTexto('+5493884000000', 'hola');
      expect(r.proveedorMensajeId).toMatch(/^simulado-/);
      expect(p.enviados).toHaveLength(1);
      expect(p.enviados[0].tipo).toBe('texto');
      await p.enviarBotones('+5491', 'x', [{ id: 't', titulo: 'Confirmo' }]);
      expect(p.enviados[1].botones?.[0].titulo).toBe('Confirmo');
      expect(llamadas).toHaveLength(0);
    } finally {
      global.fetch = fetchReal;
    }
  });
});
