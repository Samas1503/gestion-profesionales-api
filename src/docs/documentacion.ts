import { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule, OpenAPIObject } from '@nestjs/swagger';
import { timingSafeEqual } from 'node:crypto';
import { Configuracion } from '../config/configuracion';

type PeticionHttp = {
  path: string;
  headers: Record<string, string | string[] | undefined>;
};
type RespuestaHttp = {
  setHeader: (clave: string, valor: string) => void;
  status: (codigo: number) => RespuestaHttp;
  send: (cuerpo: string) => void;
  end: () => void;
};
type InstanciaExpress = {
  use: (ruta: string, ...manejadores: unknown[]) => void;
};

const VERSION_API = '0.1.0';

/**
 * RN-0.29 y ADR 0009: el documento se genera una sola vez desde los decoradores
 * y sirve a Swagger UI (/docs, JSON en /docs/openapi.json) y a Scalar (/reference).
 * Es función pura respecto de la app: el test de contrato la usa directamente (RN-0.30).
 */
export function generarDocumento(app: INestApplication): OpenAPIObject {
  const builder = new DocumentBuilder()
    .setTitle('Gestión de profesionales')
    .setDescription(
      'API multi-tenant para colegios profesionales y prestadores de salud. ' +
        'Contrato compartido con el frontend: docs/openapi/v1.yaml. ' +
        'Las operaciones autenticadas usan Bearer JWT y el header opcional ' +
        '`X-Tenant-Slug` solo como selector de tenant (RN-0.8): nunca es prueba de identidad.',
    )
    .setVersion(VERSION_API)
    .addBearerAuth({ type: 'http', scheme: 'bearer', bearerFormat: 'JWT' }, 'bearerAuth')
    .build();
  const documento = SwaggerModule.createDocument(app, builder);

  // Header X-Tenant-Slug documentado en las operaciones autenticadas (D8: es solo
  // un selector; el tenant activo sale de las membresías del usuario).
  const componentes = documento.components ?? {};
  const parametros = (componentes.parameters ??= {});
  parametros['XTenantSlug'] = {
    in: 'header',
    name: 'X-Tenant-Slug',
    required: false,
    description:
      'Selector de tenant para usuarios con más de una membresía. No es prueba de identidad.',
    schema: { type: 'string' },
  };
  documento.components = componentes;
  for (const ruta of Object.keys(documento.paths ?? {})) {
    const item = documento.paths[ruta];
    for (const metodo of ['get', 'post', 'patch', 'put', 'delete'] as const) {
      const operacion = item[metodo] as
        { security?: unknown[]; parameters?: unknown[]; 'x-roles'?: unknown } | undefined;
      if (!operacion) continue;
      const autenticada = Array.isArray(operacion.security) && operacion.security.length > 0;
      if (!autenticada) continue;
      operacion.parameters = [
        ...(operacion.parameters ?? []),
        { $ref: '#/components/parameters/XTenantSlug' },
      ];
    }
  }
  return documento;
}

/** Comparación en tiempo constante de credenciales basic auth. */
function credencialesValidas(
  encabezado: string | undefined,
  usuario: string,
  clave: string,
): boolean {
  if (!encabezado?.startsWith('Basic ')) return false;
  const decodificado = Buffer.from(encabezado.slice(6), 'base64').toString('utf8');
  const esperado = `${usuario}:${clave}`;
  const a = Buffer.from(decodificado);
  const b = Buffer.from(esperado);
  return a.length === b.length && timingSafeEqual(a, b);
}

type ApiReferenceFactory = typeof import('@scalar/nestjs-api-reference').apiReference;
type ResultadoApiReference = ReturnType<ApiReferenceFactory>;
type MiddlewareScalar = (req: unknown, res: unknown) => void;

let promesaScalar: Promise<ApiReferenceFactory> | undefined;

/**
 * Import dinámico nativo y perezoso: `@scalar/client-side-rendering` es ESM
 * puro y el loader CommonJS de Jest no lo admite. El `new Function` evita que
 * TypeScript lo transpile a require; en producción es el import normal de Node.
 * Así ninguna suite carga Scalar hasta que una request entra en /reference.
 */
function cargarApiReference(): Promise<ApiReferenceFactory> {
  promesaScalar ??= (
    new Function('especificador', 'return import(especificador)') as (
      especificador: string,
    ) => Promise<{ apiReference: ApiReferenceFactory }>
  )('@scalar/nestjs-api-reference').then((modulo) => modulo.apiReference);
  return promesaScalar;
}

/**
 * CSP propia de la documentación (ADR 0009): Swagger UI y Scalar necesitan
 * scripts y estilos inline. Scalar carga su aplicación desde jsDelivr porque
 * la integración instalada no incluye un asset local autosuficiente; el HTML
 * generado no referencia Google Fonts. helmet no aplica su CSP en estas rutas.
 */
const CSP_DOCUMENTACION = [
  "default-src 'none'",
  "script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net",
  "style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net",
  "font-src 'self' data:",
  "img-src 'self' data:",
  "connect-src 'self'",
  "worker-src 'self' blob:",
  "frame-ancestors 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

export function configurarDocumentacion(app: INestApplication, config: Configuracion): void {
  // RN-0.29: en producción la documentación queda deshabilitada por defecto;
  // si no está habilitada, las rutas no existen (404 del fallback de Express).
  if (!config.apiDocsEnabled) return;

  const documento = generarDocumento(app);
  const express = app.getHttpAdapter().getInstance() as InstanciaExpress;

  const esRutaDocumentacion = (path: string) =>
    path === '/docs' ||
    path.startsWith('/docs/') ||
    path === '/reference' ||
    path.startsWith('/reference/');

  const middlewareDocumentacion = (req: PeticionHttp, res: RespuestaHttp, next: () => void) => {
    if (!esRutaDocumentacion(req.path)) return next();
    res.setHeader('Content-Security-Policy', CSP_DOCUMENTACION);
    // En producción habilitada exige basic auth (RN-0.29, ADR 0009).
    if (config.nodeEnv === 'production') {
      const usuario = config.apiDocsUser ?? '';
      const clave = config.apiDocsPassword ?? '';
      const encabezado = req.headers['authorization'];
      const crudo = Array.isArray(encabezado) ? encabezado[0] : encabezado;
      if (!usuario || !clave || !credencialesValidas(crudo, usuario, clave)) {
        res.setHeader('WWW-Authenticate', 'Basic realm="documentacion", charset="UTF-8"');
        res.status(401).send('Credenciales de documentación requeridas');
        return;
      }
    }
    next();
  };
  express.use('/docs', middlewareDocumentacion);
  express.use('/reference', middlewareDocumentacion);

  SwaggerModule.setup('docs', app, documento, {
    jsonDocumentUrl: '/docs/openapi.json',
  });

  let middlewareScalar: MiddlewareScalar | undefined;
  express.use('/reference', (req: unknown, res: unknown, next: (error?: unknown) => void) => {
    void (async () => {
      const apiReference = await cargarApiReference();
      middlewareScalar ??= apiReference({
        content: documento,
        theme: 'default',
      } as never) as ResultadoApiReference as MiddlewareScalar;
      middlewareScalar(req, res);
    })().catch(next);
  });
}
