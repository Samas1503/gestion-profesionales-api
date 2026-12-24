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

  it('PATCH /v1/profesionales/yo publica el DTO propio estricto y su rol', () => {
    const documento = generarDocumento(app);
    const operacion = documento.paths?.['/v1/profesionales/yo']?.patch as
      | (OperacionContrato & {
          requestBody?: {
            content?: Record<string, { schema?: { $ref?: string } }>;
          };
        })
      | undefined;
    expect(operacion?.operationId).toBe('updateMiLegajo');
    expect(operacion?.['x-permiso']).toBe('datos_personales.actualizar_propio');
    expect(operacion?.['x-roles']).toEqual(['profesional']);

    const ref = operacion?.requestBody?.content?.['application/json']?.schema?.$ref;
    expect(ref).toBeTruthy();
    const nombreSchema = ref?.split('/').at(-1) as string;
    const schema = documento.components?.schemas?.[nombreSchema] as
      { properties?: Record<string, unknown> } | undefined;
    expect(Object.keys(schema?.properties ?? {}).sort()).toEqual(
      ['domicilio', 'email', 'fechaNacimiento', 'telefono'].sort(),
    );

    const tipos = documento.paths?.['/v1/tipos-documento']?.get as OperacionContrato | undefined;
    expect(tipos?.['x-roles']).toEqual(
      expect.arrayContaining(['presidencia', 'secretaria', 'tesoreria', 'profesional']),
    );
  });

  it('POST /v1/turnos publica el alta manual autenticada sin marcarla como pública', () => {
    const documento = generarDocumento(app);
    const operacion = documento.paths?.['/v1/turnos']?.post as OperacionContrato | undefined;
    expect(operacion?.operationId).toBe('createTurnoManual');
    expect(operacion?.['x-permiso']).toBe('turno.crear');
    expect(operacion?.['x-roles']).toEqual(expect.arrayContaining(['profesional']));
    expect(operacion?.['x-roles']).not.toContain('publico');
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
