import { INestApplication } from '@nestjs/common';
import { PgliteDriver } from '../../../src/database/drivers/pglite.driver';
import { nombreSchemaTenant } from '../../../src/database/provisionamiento/schema-nombre';
import { sincronizarPermisos } from '../../../src/modules/permisos/sincronizar-permisos';
import {
  TENANT_DEMO_B_ID,
  TENANT_DEMO_B_SLUG,
  TENANT_DEMO_ID,
  TENANT_DEMO_SLUG,
  USUARIOS_DEV,
  type ClaveUsuarioDev,
} from '../../../src/modules/auth/drivers/usuarios-dev';
import { crearBaseDePrueba, insertarTenantFicticio } from '../../helpers/base-de-prueba';
import { crearAppDePrueba } from '../../helpers/app-de-prueba';

// UUIDs ficticios del escenario de documentos.
export const PROF_A1 = '31000000-0000-4000-8000-000000000001';
export const PROF_A2 = '31000000-0000-4000-8000-000000000002';
export const PROF_A3 = '31000000-0000-4000-8000-000000000003';
export const PROF_B1 = '31000000-0000-4000-8000-000000000101';
export const TIPO_TITULO = '41000000-0000-4000-8000-000000000001';
export const TIPO_IDENTIDAD = '41000000-0000-4000-8000-000000000002';
export const TIPO_CERTIFICADO = '41000000-0000-4000-8000-000000000003';
export const TIPO_B_TITULO = '41000000-0000-4000-8000-000000000101';
export const DOC_A1_TITULO = '51000000-0000-4000-8000-000000000001';
export const DOC_A1_IDENTIDAD_FALTANTE = '51000000-0000-4000-8000-000000000002';

// ADR 0020: las tablas de negocio viven en el schema del tenant
// (`tenant_<slug_seguro>_<uuid12>`); el control plane queda en public.*.
export const SCHEMA_A = nombreSchemaTenant(TENANT_DEMO_ID, TENANT_DEMO_SLUG);
export const SCHEMA_B = nombreSchemaTenant(TENANT_DEMO_B_ID, TENANT_DEMO_B_SLUG);

function schemaDeTenant(tenantId: string): string {
  if (tenantId === TENANT_DEMO_ID) return SCHEMA_A;
  if (tenantId === TENANT_DEMO_B_ID) return SCHEMA_B;
  throw new Error('Tenant desconocido en el fixture: no se puede derivar el schema sin slug');
}

async function q(driver: PgliteDriver, sql: string, params: unknown[] = []): Promise<void> {
  await driver.consultarComoAdministrador(sql, params);
}

async function insertarUsuarioValidado(
  driver: PgliteDriver,
  e: { tenantId: string; userId: string; nombre: string },
): Promise<void> {
  await q(
    driver,
    `insert into public.usuarios(id, auth_proveedor, email, nombre_visible, estado)
     values ($1,'dev',$2,$3,'activo') on conflict (id) do nothing`,
    [e.userId, `${e.userId}@ejemplo.invalid`, e.nombre],
  );
  await q(
    driver,
    `insert into public.usuario_institucion(tenant_id, user_id, estado_validacion)
     values ($1,$2,'validado') on conflict (tenant_id, user_id) do nothing`,
    [e.tenantId, e.userId],
  );
}

/**
 * Escenario ficticio para documentos. Tipos obligatorios: titulo e identidad;
 * certificado no es obligatorio.
 * - A1: titulo presentado 2025; identidad con fila faltante 2025 sin presentado.
 * - A2: titulo presentado 2025 y fila faltante de titulo 2024 (no cubierta);
 *   identidad presentado 2025.
 * - A3: titulo presentado 2025 y fila faltante de titulo 2025 (cubierta);
 *   identidad presentado 2025. No aparece en faltantes.
 * - B1: legajo del tenant B, con su propio tipo, para aislamiento.
 */
export async function prepararEscenarioDocumentos(driver: PgliteDriver): Promise<void> {
  await sincronizarPermisos(driver);
  // ADR 0020: insertarTenantFicticio crea el tenant en public.tenants (control
  // plane) y provisiona su schema tenant_<slug_seguro>_<uuid12> con las migraciones.
  for (const tenant of [
    { id: TENANT_DEMO_ID, slug: 'colegio-podologos-jujuy', nombre: 'Colegio Demo' },
    { id: TENANT_DEMO_B_ID, slug: 'colegio-demo-b', nombre: 'Colegio Demo B' },
  ]) {
    await insertarTenantFicticio(driver, tenant);
  }

  const delDemo: [ClaveUsuarioDev, string][] = [
    ['presidencia', 'presidencia'],
    ['secretaria', 'secretaria'],
    ['tesoreria', 'tesoreria'],
    ['administrador-institucion', 'administrador_institucion'],
    ['profesional', 'profesional'],
    ['paciente', 'paciente'],
  ];
  let n = 0;
  for (const [clave, rol] of delDemo) {
    n += 1;
    await insertarUsuarioValidado(driver, {
      tenantId: TENANT_DEMO_ID,
      userId: USUARIOS_DEV[clave],
      nombre: `Ana Ejemplo ${n}`,
    });
    await q(driver, 'insert into public.membresias(tenant_id,user_id,rol) values($1,$2,$3)', [
      TENANT_DEMO_ID,
      USUARIOS_DEV[clave],
      rol,
    ]);
  }
  await insertarUsuarioValidado(driver, {
    tenantId: TENANT_DEMO_B_ID,
    userId: USUARIOS_DEV['secretaria-b'],
    nombre: 'Gabi Ejemplo',
  });
  await q(driver, 'insert into public.membresias(tenant_id,user_id,rol) values($1,$2,$3)', [
    TENANT_DEMO_B_ID,
    USUARIOS_DEV['secretaria-b'],
    'secretaria',
  ]);

  const profesionales: [string, string, string, string, string][] = [
    [PROF_A1, TENANT_DEMO_ID, 'Ana Ejemplo', 'MP-0001', 'habilitado'],
    [PROF_A2, TENANT_DEMO_ID, 'Bruno Ficticio', 'MP-0002', 'habilitado'],
    [PROF_A3, TENANT_DEMO_ID, 'Carla Muestra', 'MP-0003', 'pendiente'],
    [PROF_B1, TENANT_DEMO_B_ID, 'Dario Ejemplo', 'MP-0101', 'habilitado'],
  ];
  for (const [id, tenantId, nombreCompleto, matricula, estado] of profesionales) {
    // `profesionales` es tabla del schema tenant (ADR 0020); el nombre lo da
    // schemaDeTenant(tenantId), validado y seguro para interpolar.
    await q(
      driver,
      `insert into ${schemaDeTenant(tenantId)}.profesionales(
         id, tenant_id, nombre_completo, matricula, estado_habilitacion, datos
       ) values ($1,$2,$3,$4,$5,'{}'::jsonb)`,
      [id, tenantId, nombreCompleto, matricula, estado],
    );
  }

  const tipos: [string, string, string, string, boolean][] = [
    [TIPO_TITULO, TENANT_DEMO_ID, 'titulo', 'Título habilitante', true],
    [TIPO_IDENTIDAD, TENANT_DEMO_ID, 'documento_identidad', 'Documento de identidad', true],
    [
      TIPO_CERTIFICADO,
      TENANT_DEMO_ID,
      'certificado_antecedentes',
      'Certificado de antecedentes',
      false,
    ],
    [TIPO_B_TITULO, TENANT_DEMO_B_ID, 'titulo', 'Título habilitante', true],
  ];
  for (const [id, tenantId, codigo, nombre, obligatorio] of tipos) {
    await q(
      driver,
      `insert into ${schemaDeTenant(tenantId)}.tipos_documento(
         id, tenant_id, codigo, nombre, obligatorio
       ) values($1,$2,$3,$4,$5)`,
      [id, tenantId, codigo, nombre, obligatorio],
    );
  }

  await q(
    driver,
    `insert into ${SCHEMA_A}.documentos(id,tenant_id,profesional_id,tipo_documento_id,estado,anio,presentado_en)
     values
       ($1,$2,$3,$4,'presentado',2025,'2025-03-01T12:00:00Z'),
       ($5,$2,$3,$6,'faltante',2025,null),
       ('51000000-0000-4000-8000-000000000003',$2,$7,$4,'presentado',2025,'2025-02-01T12:00:00Z'),
       ('51000000-0000-4000-8000-000000000004',$2,$7,$4,'faltante',2024,null),
       ('51000000-0000-4000-8000-000000000005',$2,$7,$6,'presentado',2025,'2025-02-02T12:00:00Z'),
       ('51000000-0000-4000-8000-000000000006',$2,$8,$4,'presentado',2025,'2025-01-01T12:00:00Z'),
       ('51000000-0000-4000-8000-000000000007',$2,$8,$4,'faltante',2025,null),
       ('51000000-0000-4000-8000-000000000008',$2,$8,$6,'presentado',2025,'2025-01-02T12:00:00Z')`,
    [
      DOC_A1_TITULO,
      TENANT_DEMO_ID,
      PROF_A1,
      TIPO_TITULO,
      DOC_A1_IDENTIDAD_FALTANTE,
      TIPO_IDENTIDAD,
      PROF_A2,
      PROF_A3,
    ],
  );
}

export async function crearAppDocumentos(): Promise<{
  app: INestApplication;
  driver: PgliteDriver;
  cerrar: () => Promise<void>;
}> {
  const base = await crearBaseDePrueba();
  await prepararEscenarioDocumentos(base.driver);
  const prueba = await crearAppDePrueba({
    driver: base.driver,
    env: { THROTTLE_GLOBAL_POR_MINUTO: '100000', THROTTLE_AUTH_POR_MINUTO: '100000' },
  });
  return {
    app: prueba.app,
    driver: base.driver,
    cerrar: async () => {
      await prueba.cerrar();
      await base.cerrar();
    },
  };
}
