import { HealthController } from './health.controller';
import { DbDriver } from '../database/db-driver';
import { ErrorDeDominio } from '../common/errors/error-de-dominio';

function driverFalso(consulta: () => Promise<unknown>): DbDriver {
  return {
    nombre: 'pglite',
    iniciar: async () => undefined,
    transaccion: async (
      _s: unknown,
      fn: (trx: { query: () => Promise<never[]> }) => Promise<unknown>,
    ) => {
      await consulta();
      return fn({ query: async () => [] });
    },
    ejecutarComoAdministrador: async () => undefined,
    cerrar: async () => undefined,
  } as unknown as DbDriver;
}

describe('HealthController', () => {
  it('responde ok sin depender de la base', () => {
    const controller = new HealthController();
    expect(controller.getHealth()).toEqual({
      status: 'ok',
      service: 'gestion-profesionales-api',
    });
  });

  it('ready responde 200 cuando SELECT 1 funciona', async () => {
    const controller = new HealthController(driverFalso(async () => undefined));
    await expect(controller.getReadiness()).resolves.toEqual({ status: 'ready' });
  });

  it('ready lanza SERVICIO_NO_DISPONIBLE cuando la base falla', async () => {
    const controller = new HealthController(
      driverFalso(async () => {
        throw new Error('caida simulada');
      }),
    );
    await expect(controller.getReadiness()).rejects.toMatchObject({
      codigo: 'SERVICIO_NO_DISPONIBLE',
    });
    await expect(controller.getReadiness()).rejects.toBeInstanceOf(ErrorDeDominio);
  });

  it('ready lanza SERVICIO_NO_DISPONIBLE cuando la base supera el timeout', async () => {
    const controller = new HealthController(
      driverFalso(() => new Promise(() => undefined)), // nunca resuelve
    );
    await expect(controller.getReadiness()).rejects.toBeInstanceOf(ErrorDeDominio);
  }, 10000);
});
