import { ArgumentsHost, HttpException } from '@nestjs/common';
import {
  ProblemDetailsFilter,
  codigoDeBaseDeDatos,
} from '../../../src/common/filters/problem-details.filter';
import { ErrorDeBaseDeDatos } from '../../../src/database/errores-base-de-datos';
import { ErrorTenantSinSchema } from '../../../src/database/db-driver';
import { ErrorDeDominio } from '../../../src/common/errors/error-de-dominio';
import { CATALOGO_ERRORES, CodigoError } from '../../../src/common/errors/catalogo-errores';

type Captura = {
  status?: number;
  contentType?: string;
  cuerpo?: Record<string, unknown>;
  headers: Record<string, string>;
};

function ejecutarFiltro(exception: unknown): Captura {
  const captura: Captura = { headers: {} };
  const res = {
    status(n: number) {
      captura.status = n;
      return res;
    },
    contentType(v: string) {
      captura.contentType = v;
      return res;
    },
    setHeader(n: string, v: string) {
      captura.headers[n.toLowerCase()] = v;
    },
    json(x: unknown) {
      captura.cuerpo = x as Record<string, unknown>;
    },
  };
  const host = {
    switchToHttp: () => ({
      getResponse: () => res,
      getRequest: () => ({ originalUrl: '/v1/prueba?token=no-importa' }),
    }),
  } as unknown as ArgumentsHost;
  new ProblemDetailsFilter().catch(exception, host);
  return captura;
}

function errorPg(codigo: string): ErrorDeBaseDeDatos {
  return new ErrorDeBaseDeDatos(
    'duplicate key value violates unique constraint "matricula_unica" detalle: datos internos',
    codigo,
    'matricula_unica',
  );
}

describe('ProblemDetailsFilter: mapeo RN-0.19', () => {
  it.each([
    ['23P01', 'CONFLICTO', 409],
    ['23505', 'CONFLICTO', 409],
    ['23503', 'REFERENCIA_INVALIDA', 422],
    ['23514', 'SOLICITUD_INVALIDA', 400],
    ['42501', 'SIN_PERMISO', 403],
    ['57014', 'SERVICIO_NO_DISPONIBLE', 503],
    ['08006', 'SERVICIO_NO_DISPONIBLE', 503],
    ['08001', 'SERVICIO_NO_DISPONIBLE', 503],
    ['57P01', 'SERVICIO_NO_DISPONIBLE', 503],
    ['XXXXX', 'ERROR_INTERNO', 500],
  ] as const)('Postgres %s responde %s (%i)', (codigoPg, esperado, status) => {
    const captura = ejecutarFiltro(errorPg(codigoPg));
    expect(captura.status).toBe(status);
    expect(captura.cuerpo?.codigo).toBe(esperado);
    expect(captura.cuerpo?.status).toBe(status);
    expect(captura.contentType).toBe('application/problem+json');
  });

  it('un tenant sin schema activo responde 503 sin exponer el tenantId', () => {
    const tenantId = '10000000-0000-4000-8000-000000000099';
    const captura = ejecutarFiltro(new ErrorTenantSinSchema(tenantId));
    expect(captura.status).toBe(503);
    expect(captura.cuerpo?.codigo).toBe('SERVICIO_NO_DISPONIBLE');
    expect(JSON.stringify(captura.cuerpo)).not.toContain(tenantId);
  });

  it('nunca expone SQL, constraint, valor ni mensaje interno', () => {
    const captura = ejecutarFiltro(errorPg('23505'));
    const texto = JSON.stringify(captura.cuerpo);
    expect(texto).not.toContain('matricula_unica');
    expect(texto).not.toContain('duplicate key');
    expect(texto).not.toContain('datos internos');
    expect(texto).not.toContain('no-importa');
  });

  it('cada código del catálogo tiene status coherente y formato problem+json', () => {
    for (const [codigo, def] of Object.entries(CATALOGO_ERRORES) as [
      CodigoError,
      { status: number; titulo: string },
    ][]) {
      const captura = ejecutarFiltro(new ErrorDeDominio(codigo));
      expect(captura.status).toBe(def.status);
      expect(captura.cuerpo?.codigo).toBe(codigo);
      expect(captura.cuerpo?.type).toBe(`urn:problema:${codigo.toLowerCase()}`);
      expect(captura.cuerpo?.title).toBe(def.titulo);
      expect(captura.cuerpo).toHaveProperty('instance');
      expect(captura.cuerpo).toHaveProperty('requestId');
    }
  });

  it.each([
    [400, 'SOLICITUD_INVALIDA'],
    [401, 'NO_AUTENTICADO'],
    [403, 'SIN_PERMISO'],
    [404, 'NO_ENCONTRADO'],
    [409, 'CONFLICTO'],
    [413, 'CUERPO_DEMASIADO_GRANDE'],
    [415, 'TIPO_DE_CONTENIDO_NO_SOPORTADO'],
    [428, 'IDEMPOTENCIA_REQUERIDA'],
    [429, 'DEMASIADAS_SOLICITUDES'],
    [501, 'NO_IMPLEMENTADO'],
    [503, 'SERVICIO_NO_DISPONIBLE'],
  ] as const)('HttpException %i mapea a %s', (status, esperado) => {
    const captura = ejecutarFiltro(new HttpException('error', status));
    expect(captura.cuerpo?.codigo).toBe(esperado);
    expect(captura.status).toBe(CATALOGO_ERRORES[esperado as CodigoError].status);
  });

  it('429 incluye el header Retry-After', () => {
    const captura = ejecutarFiltro(new HttpException('error', 429));
    expect(captura.headers['retry-after']).toBeDefined();
    expect(Number(captura.headers['retry-after'])).toBeGreaterThan(0);
  });

  it('errores de body-parser con status numérico mapean a 413', () => {
    const errorBodyParser = Object.assign(new Error('request entity too large'), {
      status: 413,
      type: 'entity.too.large',
    });
    const captura = ejecutarFiltro(errorBodyParser);
    expect(captura.status).toBe(413);
    expect(captura.cuerpo?.codigo).toBe('CUERPO_DEMASIADO_GRANDE');
    expect(JSON.stringify(captura.cuerpo)).not.toContain('request entity too large');
  });

  it('un error desconocido responde 500 sin filtrar el mensaje', () => {
    const captura = ejecutarFiltro(new Error('detalle interno del motor'));
    expect(captura.status).toBe(500);
    expect(captura.cuerpo?.codigo).toBe('ERROR_INTERNO');
    expect(JSON.stringify(captura.cuerpo)).not.toContain('detalle interno del motor');
  });

  it('codigoDeBaseDeDatos es una función pura del código', () => {
    expect(codigoDeBaseDeDatos('23503')).toBe('REFERENCIA_INVALIDA');
    expect(codigoDeBaseDeDatos('23514')).toBe('SOLICITUD_INVALIDA');
    expect(codigoDeBaseDeDatos('00000')).toBe('ERROR_INTERNO');
  });
});
