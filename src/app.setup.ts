import {
  BadRequestException,
  INestApplication,
  ValidationPipe,
  VersioningType,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ValidationError } from 'class-validator';
import { ProblemDetailsFilter } from './common/filters/problem-details.filter';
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

export function configureApp(app: INestApplication): void {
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
  const config = app.get(ConfigService).get<Configuracion>('configuracion') as Configuracion;
  configurarDocumentacion(app, config);
  app.enableShutdownHooks();
}
