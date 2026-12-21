import {
  BadRequestException,
  INestApplication,
  ValidationPipe,
  VersioningType,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { ValidationError } from 'class-validator';
import helmet from 'helmet';
import { ProblemDetailsFilter } from './common/filters/problem-details.filter';
import { IdempotenciaInterceptor } from './common/interceptors/idempotencia.interceptor';
import { TransactionRunner } from './database/transaction-runner';
import { configurarDocumentacion } from './docs/documentacion';
import { Configuracion } from './config/configuracion';

function erroresValidacion(errores: ValidationError[]): { campo: string; mensaje: string }[] {
  return errores.flatMap((error) => {
    const mensajes = Object.values(error.constraints ?? {});
    return mensajes.length
      ? mensajes.map((mensaje) => ({ campo: error.property, mensaje }))
      : [{ campo: error.property, mensaje: 'Valor inválido' }];
  });
}

type InstanciaExpress = {
  set: (clave: string, valor: unknown) => void;
  disable: (clave: string) => void;
};

/** RN-0.23: entero de saltos o lista de CIDR; nunca true ni '*'. */
function parsearTrustProxy(crudo: string): number | string[] {
  if (/^\d+$/.test(crudo)) return Number(crudo);
  return crudo.split(',').map((x) => x.trim());
}

type MiddlewareHttp = (req: PeticionHttp, res: unknown, next: () => void) => void;
type PeticionHttp = { path: string };

export function configureApp(app: INestApplication): void {
  const config = app.get(ConfigService).get<Configuracion>('configuracion') as Configuracion;

  const express = app.getHttpAdapter().getInstance() as InstanciaExpress;
  express.set('trust proxy', parsearTrustProxy(config.trustProxy));
  express.disable('x-powered-by');

  // RN-0.36: helmet. En JSON la CSP es default-src 'none'; frame-ancestors 'none'.
  // /docs y /reference quedan con la CSP propia de la documentación (ADR 0009, WI-H):
  // por eso en esas rutas helmet no aplica contentSecurityPolicy.
  const opcionesBase = {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'none'"],
        frameAncestors: ["'none'"],
      },
    },
    strictTransportSecurity:
      config.nodeEnv === 'production' ? { maxAge: 15552000, includeSubDomains: true } : false,
    referrerPolicy: { policy: 'no-referrer' as const },
  };
  const cascoJson = helmet(opcionesBase) as unknown as MiddlewareHttp;
  const cascoDocumentacion = helmet({
    ...opcionesBase,
    contentSecurityPolicy: false,
  }) as unknown as MiddlewareHttp;
  const middlewareCasco: MiddlewareHttp = (req, res, next) => {
    if (req.path.startsWith('/docs') || req.path.startsWith('/reference')) {
      return cascoDocumentacion(req, res, next);
    }
    return cascoJson(req, res, next);
  };
  app.use(middlewareCasco);

  // RN-0.24 y RN-0.37: orígenes exactos, sin comodín, credentials false.
  const origenes = new Set(config.corsOrigins);
  app.enableCors({
    origin: (origen: string | undefined, devolver: (e: null, o: string | false) => void) => {
      devolver(null, typeof origen === 'string' && origenes.has(origen) ? origen : false);
    },
    credentials: false,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'X-Tenant-Slug',
      'Idempotency-Key',
      'X-Request-Id',
    ],
    exposedHeaders: ['X-Request-Id', 'Retry-After'],
    maxAge: 600,
  });

  // RN-0.25: límite de body JSON configurable con BODY_LIMIT (default 100 kB).
  (
    app as unknown as { useBodyParser: (tipo: string, opciones: { limit: string }) => void }
  ).useBodyParser('json', { limit: config.bodyLimit });

  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      exceptionFactory: (errores) =>
        new BadRequestException({
          message: 'Solicitud inválida',
          errores: erroresValidacion(errores),
        }),
    }),
  );
  app.useGlobalFilters(new ProblemDetailsFilter());
  app.useGlobalInterceptors(
    new IdempotenciaInterceptor(app.get(Reflector), app.get(TransactionRunner)),
  );
  configurarDocumentacion(app, config);
  app.enableShutdownHooks();
}
