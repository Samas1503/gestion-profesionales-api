import { waitUntil } from '@vercel/functions';
import { AuditoriaSolicitudMiddleware } from '../../src/modules/auditoria/auditoria-solicitud.middleware';
import { AuditoriaService } from '../../src/modules/auditoria/auditoria.service';

/**
 * GB-50: en Vercel la instancia se congela al enviarse la respuesta, así que la
 * fila de auditoría de la solicitud se registra con `waitUntil` para que el
 * runtime mantenga viva la instancia hasta que la escritura termine. Fuera de
 * Vercel el comportamiento es el de siempre (fire-and-forget).
 */
jest.mock('@vercel/functions', () => ({ waitUntil: jest.fn() }));

const waitUntilMock = waitUntil as jest.Mock;

type Handlers = { finish?: () => void; close?: () => void };

function armarRes(status = 200) {
  const handlers: Handlers = {};
  const res = {
    statusCode: status,
    locals: {},
    on(evento: 'finish' | 'close', cb: () => void) {
      handlers[evento] = cb;
    },
    getHeader: () => undefined,
  };
  return { res, handlers };
}

function armarReq(path = '/v1/credenciales') {
  return {
    method: 'GET',
    path,
    ip: '127.0.0.1',
    params: {},
    headers: {},
    route: { path },
  };
}

function armarAuditoria() {
  let resolverAuditoria: (() => void) | null = null;
  let rechazarAuditoria: ((e: Error) => void) | null = null;
  const auditoria = {
    registrarSolicitud: jest.fn(
      () =>
        new Promise<void>((resolve, reject) => {
          resolverAuditoria = resolve;
          rechazarAuditoria = reject;
        }),
    ),
    tenantIdPorSlug: jest.fn(async () => null),
  };
  return {
    auditoria: auditoria as unknown as AuditoriaService,
    mock: auditoria,
    resolverAuditoria: () => resolverAuditoria?.(),
    rechazarAuditoria: (e: Error) => rechazarAuditoria?.(e),
  };
}

const microtasks = async (vueltas = 6) => {
  for (let i = 0; i < vueltas; i++) await Promise.resolve();
};

describe('AuditoriaSolicitudMiddleware — retención serverless (GB-50)', () => {
  const vercelOriginal = process.env.VERCEL;
  let next: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    next = jest.fn();
  });

  afterEach(() => {
    if (vercelOriginal === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = vercelOriginal;
  });

  describe('en Vercel (VERCEL definido)', () => {
    beforeEach(() => {
      process.env.VERCEL = '1';
    });

    it('registra una promesa con waitUntil al inicio de la request y no demora next()', () => {
      const { auditoria } = armarAuditoria();
      const middleware = new AuditoriaSolicitudMiddleware(auditoria);
      const { res } = armarRes();
      middleware.use(armarReq(), res, next);
      expect(waitUntilMock).toHaveBeenCalledTimes(1);
      expect(waitUntilMock.mock.calls[0][0]).toBeInstanceOf(Promise);
      expect(next).toHaveBeenCalledTimes(1);
    });

    it('la promesa registrada no se completa hasta que termina la escritura de auditoría', async () => {
      const { auditoria, mock, resolverAuditoria } = armarAuditoria();
      const middleware = new AuditoriaSolicitudMiddleware(auditoria);
      const { res, handlers } = armarRes();
      middleware.use(armarReq(), res, next);

      const registrada = waitUntilMock.mock.calls[0][0] as Promise<unknown>;
      let completada = false;
      void registrada.then(() => {
        completada = true;
      });

      handlers.finish!();
      await microtasks();
      expect(mock.registrarSolicitud).toHaveBeenCalledTimes(1);
      expect(completada).toBe(false); // la escritura sigue pendiente: la instancia se mantiene viva

      resolverAuditoria();
      await microtasks();
      expect(completada).toBe(true); // recién cuando la escritura terminó
    });

    it('si la auditoría falla la respuesta no cambia, no se propaga y la promesa igual se completa', async () => {
      const { auditoria, rechazarAuditoria } = armarAuditoria();
      const middleware = new AuditoriaSolicitudMiddleware(auditoria);
      const { res, handlers } = armarRes();
      middleware.use(armarReq(), res, next);
      const registrada = waitUntilMock.mock.calls[0][0] as Promise<unknown>;
      let completada = false;
      let rechazada = false;
      void registrada.then(
        () => {
          completada = true;
        },
        () => {
          rechazada = true;
        },
      );

      expect(() => handlers.finish!()).not.toThrow();
      await microtasks();
      rechazarAuditoria(new Error('base caída'));
      await microtasks();
      // La fila se pierde (como siempre) pero ni la respuesta ni la retención se rompen.
      expect(completada).toBe(true);
      expect(rechazada).toBe(false);
    });

    it('si waitUntil falla al registrarse la escritura queda fire-and-forget sin propagar', async () => {
      waitUntilMock.mockImplementationOnce(() => {
        throw new Error('runtime sin contexto');
      });
      const { auditoria, mock, resolverAuditoria } = armarAuditoria();
      const middleware = new AuditoriaSolicitudMiddleware(auditoria);
      const { res, handlers } = armarRes();
      expect(() => middleware.use(armarReq(), res, next)).not.toThrow();
      expect(next).toHaveBeenCalledTimes(1);

      handlers.finish!();
      await microtasks();
      expect(mock.registrarSolicitud).toHaveBeenCalledTimes(1);
      resolverAuditoria();
      await microtasks();
    });

    it('una request abortada (close sin finish) completa la promesa sin escribir ni retener la instancia', async () => {
      const { auditoria, mock } = armarAuditoria();
      const middleware = new AuditoriaSolicitudMiddleware(auditoria);
      const { res, handlers } = armarRes();
      middleware.use(armarReq(), res, next);
      const registrada = waitUntilMock.mock.calls[0][0] as Promise<unknown>;
      let completada = false;
      void registrada.then(() => {
        completada = true;
      });

      handlers.close!();
      await microtasks();
      expect(completada).toBe(true);
      expect(mock.registrarSolicitud).not.toHaveBeenCalled();
    });

    it('close después de finish no pisa la retención del trabajo real', async () => {
      const { auditoria, resolverAuditoria } = armarAuditoria();
      const middleware = new AuditoriaSolicitudMiddleware(auditoria);
      const { res, handlers } = armarRes();
      middleware.use(armarReq(), res, next);
      const registrada = waitUntilMock.mock.calls[0][0] as Promise<unknown>;
      let completada = false;
      void registrada.then(() => {
        completada = true;
      });

      handlers.finish!(); // orden real: finish primero, close después
      handlers.close!();
      await microtasks();
      expect(completada).toBe(false); // sigue retenida: close llegó segundo y es no-op
      resolverAuditoria();
      await microtasks();
      expect(completada).toBe(true);
    });
  });

  describe('fuera de Vercel', () => {
    beforeEach(() => {
      delete process.env.VERCEL;
    });

    it('no usa waitUntil y la escritura corre fire-and-forget como siempre', async () => {
      const { auditoria, mock, resolverAuditoria } = armarAuditoria();
      const middleware = new AuditoriaSolicitudMiddleware(auditoria);
      const { res, handlers } = armarRes();
      middleware.use(armarReq(), res, next);
      expect(waitUntilMock).not.toHaveBeenCalled();
      expect(next).toHaveBeenCalledTimes(1);

      handlers.finish!();
      await microtasks();
      expect(mock.registrarSolicitud).toHaveBeenCalledTimes(1);
      resolverAuditoria();
      await microtasks();
    });
  });
});
