/**
 * Utilidades compartidas de los tests de la matriz endpoint × rol (WI-R):
 * levantar la app de prueba, sembrar datos ficticios y descubrir las
 * operaciones del documento Swagger.
 */
import { INestApplication } from '@nestjs/common';
import { DocumentBuilder, OpenAPIObject, SwaggerModule } from '@nestjs/swagger';
import { randomBytes } from 'node:crypto';
import { PgliteDriver } from '../../../src/database/drivers/pglite.driver';
import { crearAppDePrueba, insertarDatosAuthDePrueba } from '../../helpers';
import {
  TENANT_DEMO_ID,
  TENANT_DEMO_SLUG,
  USUARIOS_DEV,
} from '../../../src/modules/auth/drivers/usuarios-dev';
import { nombreSchemaTenant } from '../../../src/database/provisionamiento/schema-nombre';
import { extraerOperaciones, OperacionDescubierta } from './generar-documento';

export const SLUG = 'colegio-podologos-jujuy';
// ADR 0020/0021: los datos operativos viven en el schema del tenant, no en public.
const SCHEMA_DEMO = nombreSchemaTenant(TENANT_DEMO_ID, TENANT_DEMO_SLUG);
/** UUID ficticio válido que no existe en la base (para parámetros de ruta). */
export const UUID_FICTICIO = '00000000-0000-4000-8000-000000000000';
export const PROFESIONAL_SEMILLA = '30000000-0000-4000-8000-000000000001';
export const CONTENIDO_SEMILLA = '30000000-0000-4000-8000-000000000002';

/** Token de verificación de credencial de 43 caracteres, generado en cada corrida. */
export function tokenDe43Caracteres(): string {
  return randomBytes(32).toString('base64url');
}

/** Sustituye los parámetros de ruta por valores ficticios válidos. */
export function resolverRuta(ruta: string): string {
  return ruta.replaceAll(/\{(\w+)\}/g, (_coincidencia, parametro: string) => {
    if (parametro === 'tenantSlug') return SLUG;
    if (parametro === 'token') return tokenDe43Caracteres();
    if (parametro === 'rol') return 'secretaria';
    return UUID_FICTICIO;
  });
}

export type EntornoMatriz = {
  app: INestApplication;
  driver: PgliteDriver;
  cerrar: () => Promise<void>;
  documento: OpenAPIObject;
  operaciones: OperacionDescubierta[];
};

/**
 * App de prueba con los usuarios dev en sus tenants y el seed ficticio propio:
 * el legajo de «Ana Ejemplo» (MP-0001, habilitada y vinculada al usuario dev
 * profesional) y el contenido publicado «Curso de ejemplo», ambos en
 * colegio-podologos-jujuy.
 */
export async function crearEntornoMatriz(): Promise<EntornoMatriz> {
  const prueba = await crearAppDePrueba();
  const { app, driver } = prueba;
  await insertarDatosAuthDePrueba(driver);
  await driver.ejecutarComoAdministrador(
    `insert into ${SCHEMA_DEMO}.profesionales (id, tenant_id, user_id, nombre_completo, matricula, estado_habilitacion)
     values ('${PROFESIONAL_SEMILLA}', '${TENANT_DEMO_ID}', '${USUARIOS_DEV.profesional}', 'Ana Ejemplo', 'MP-0001', 'habilitado')`,
  );
  await driver.ejecutarComoAdministrador(
    `insert into ${SCHEMA_DEMO}.contenidos (id, tenant_id, tipo, titulo, cuerpo, publicado, inicio, fin, abierto_otras_provincias)
     values ('${CONTENIDO_SEMILLA}', '${TENANT_DEMO_ID}', 'curso', 'Curso de ejemplo', 'Contenido de ejemplo.', true, '2027-01-01T09:00:00-03:00', '2027-12-01T18:00:00-03:00', true)`,
  );
  const documento = SwaggerModule.createDocument(app, new DocumentBuilder().build());
  return {
    app,
    driver,
    cerrar: prueba.cerrar,
    documento,
    operaciones: extraerOperaciones(documento),
  };
}
