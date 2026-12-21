import { INestApplication } from '@nestjs/common';
import { OperationObject } from '@nestjs/swagger';
import request from 'supertest';
import { generarDocumento } from '../../src/docs/documentacion';
import { crearAppDePrueba } from '../helpers';

const METODOS = ['get', 'post', 'patch', 'put', 'delete'] as const;

type OperacionContrato = OperationObject & Record<string, unknown>;

function operacionesV1(documento: ReturnType<typeof generarDocumento>) {
  const operaciones: { ruta: string; metodo: string; operacion: OperacionContrato }[] = [];
  for (const [ruta, item] of Object.entries(documento.paths ?? {})) {
    if (!ruta.startsWith('/v1')) continue;
    for (const metodo of METODOS) {
      const operacion = (item as Record<string, unknown>)[metodo] as OperacionContrato | undefined;
      if (operacion) operaciones.push({ ruta, metodo, operacion });
    }
  }
  return operaciones;
}

describe('contrato de documentación OpenAPI', () => {
  let app: INestApplication;
  let cerrar: () => Promise<void>;

  beforeAll(async () => {
    const entorno = await crearAppDePrueba();
    app = entorno.app;
    cerrar = entorno.cerrar;
  }, 120000);

  afterAll(async () => {
    await cerrar();
  });

  it('toda operación /v1 tiene operationId único', () => {
    const operaciones = operacionesV1(generarDocumento(app));
    expect(operaciones.length).toBeGreaterThan(0);
    const porId = new Map<string, string[]>();
    for (const { ruta, metodo, operacion } of operaciones) {
      expect(typeof operacion.operationId).toBe('string');
      expect(operacion.operationId).not.toBe('');
      const clave = `${metodo.toUpperCase()} ${ruta}`;
      porId.set(operacion.operationId as string, [
        ...(porId.get(operacion.operationId as string) ?? []),
        clave,
      ]);
    }
    const duplicados = [...porId.entries()].filter(([, rutas]) => rutas.length > 1);
    expect(duplicados).toEqual([]);
  });

  it('toda operación /v1 con x-permiso publica x-roles', () => {
    const faltantes = operacionesV1(generarDocumento(app))
      .filter(({ operacion }) => typeof operacion['x-permiso'] === 'string')
      .filter(
        ({ operacion }) =>
          !Array.isArray(operacion['x-roles']) || operacion['x-roles'].length === 0,
      )
      .map(
        ({ ruta, metodo, operacion }) =>
          `${metodo.toUpperCase()} ${ruta} (${operacion.operationId})`,
      );
    expect(faltantes).toEqual([]);
  });

  it('en desarrollo /docs/openapi.json y /reference responden 200', async () => {
    const servidor = app.getHttpServer() as never;
    const json = await request(servidor).get('/docs/openapi.json');
    expect(json.status).toBe(200);
    expect(json.body.openapi).toBeDefined();

    const reference = await request(servidor).get('/reference');
    expect(reference.status).toBe(200);
    expect(reference.text).toContain('createApiReference');
  });
});
