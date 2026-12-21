import { INestApplication } from '@nestjs/common';
import { PgliteDriver } from '../../../src/database/drivers/pglite.driver';
import { nombreSchemaTenant } from '../../../src/database/provisionamiento/schema-nombre';
import {
  TENANT_DEMO_B_ID,
  TENANT_DEMO_B_SLUG,
  TENANT_DEMO_ID,
  TENANT_DEMO_SLUG,
  USUARIOS_DEV,
  type ClaveUsuarioDev,
} from '../../../src/modules/auth/drivers/usuarios-dev';
import { crearAppDePrueba, insertarMembresia, insertarTenantFicticio } from '../../helpers';
import { crearBaseDePrueba } from '../../helpers/base-de-prueba';

export const PROF_A1 = '30000000-0000-4000-8000-000000000001';
export const PROF_A2 = '30000000-0000-4000-8000-000000000002';
export const PROF_B1 = '30000000-0000-4000-8000-000000000101';
export const TIPO_TITULO = '40000000-0000-4000-8000-000000000001';
export const TIPO_B = '40000000-0000-4000-8000-000000000101';
export const DOC_TITULO_A1 = '50000000-0000-4000-8000-000000000001';
export const DOC_RECHAZADO_A1 = '50000000-0000-4000-8000-000000000002';
export const DOC_PRESENTADO_A2 = '50000000-0000-4000-8000-000000000003';
export const DOC_B1 = '50000000-0000-4000-8000-000000000101';
export const FORM_BASE = '70000000-0000-4000-8000-000000000001';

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

async function insertarProfesional(
  driver: PgliteDriver,
  e: {
    id: string;
    tenantId: string;
    userId?: string | null;
    nombre: string;
    matricula: string;
  },
): Promise<void> {
  // `profesionales` es tabla del schema tenant (ADR 0020); el nombre lo da
  // schemaDeTenant(tenantId), validado y seguro para interpolar.
  await q(
    driver,
    `insert into ${schemaDeTenant(e.tenantId)}.profesionales(
       id, tenant_id, user_id, nombre_completo, matricula, estado_habilitacion, nombre, apellido
     ) values ($1,$2,$3,$4,$5,'habilitado','Ana','Ejemplo')`,
    [e.id, e.tenantId, e.userId ?? null, e.nombre, e.matricula],
  );
}

/** Escenario ficticio y autónomo de WI-N: auth, dos legajos, documentos y una formación base. */
export async function prepararEscenarioFormacion(driver: PgliteDriver): Promise<void> {
  await insertarTenantFicticio(driver, {
    id: TENANT_DEMO_ID,
    slug: 'colegio-podologos-jujuy',
    nombre: 'Colegio Demo',
  });
  await insertarTenantFicticio(driver, {
    id: TENANT_DEMO_B_ID,
    slug: 'colegio-demo-b',
    nombre: 'Colegio Demo B',
  });

  const delDemo: [ClaveUsuarioDev, string][] = [
    ['presidencia', 'presidencia'],
    ['secretaria', 'secretaria'],
    ['tesoreria', 'tesoreria'],
    ['administrador-institucion', 'administrador_institucion'],
    ['profesional', 'profesional'],
    ['paciente', 'paciente'],
  ];
  for (const [clave, rol] of delDemo) {
    await insertarMembresia(driver, { tenantId: TENANT_DEMO_ID, userId: USUARIOS_DEV[clave], rol });
  }
  await insertarMembresia(driver, {
    tenantId: TENANT_DEMO_B_ID,
    userId: USUARIOS_DEV['secretaria-b'],
    rol: 'secretaria',
  });

  await insertarProfesional(driver, {
    id: PROF_A1,
    tenantId: TENANT_DEMO_ID,
    userId: USUARIOS_DEV.profesional,
    nombre: 'Ana Ejemplo',
    matricula: 'MP-0001',
  });
  await insertarProfesional(driver, {
    id: PROF_A2,
    tenantId: TENANT_DEMO_ID,
    nombre: 'Bruno Ejemplo',
    matricula: 'MP-0002',
  });
  await insertarProfesional(driver, {
    id: PROF_B1,
    tenantId: TENANT_DEMO_B_ID,
    nombre: 'Carla Ejemplo',
    matricula: 'MP-0101',
  });

  await q(
    driver,
    `insert into ${SCHEMA_A}.tipos_documento(id,tenant_id,codigo,nombre,obligatorio)
     values($1,$2,$3,$4,true)`,
    [TIPO_TITULO, TENANT_DEMO_ID, 'titulo', 'Título habilitante'],
  );
  await q(
    driver,
    `insert into ${SCHEMA_B}.tipos_documento(id,tenant_id,codigo,nombre,obligatorio)
     values($1,$2,$3,$4,true)`,
    [TIPO_B, TENANT_DEMO_B_ID, 'titulo', 'Título habilitante'],
  );
  // Los documentos de cada tenant van en su propio schema (ADR 0020).
  await q(
    driver,
    `insert into ${SCHEMA_A}.documentos(id,tenant_id,profesional_id,tipo_documento_id,estado,anio,presentado_en)
     values
       ($1,$4,$5,$7,'presentado',2025,now()),
       ($2,$4,$5,$7,'rechazado',2025,null),
       ($3,$4,$6,$7,'presentado',2025,now())`,
    [
      DOC_TITULO_A1,
      DOC_RECHAZADO_A1,
      DOC_PRESENTADO_A2,
      TENANT_DEMO_ID,
      PROF_A1,
      PROF_A2,
      TIPO_TITULO,
    ],
  );
  await q(
    driver,
    `insert into ${SCHEMA_B}.documentos(id,tenant_id,profesional_id,tipo_documento_id,estado,anio,presentado_en)
     values ($1,$2,$3,$4,'presentado',2025,now())`,
    [DOC_B1, TENANT_DEMO_B_ID, PROF_B1, TIPO_B],
  );
  await q(
    driver,
    `insert into ${SCHEMA_A}.formaciones(
       id,tenant_id,profesional_id,tipo,titulo,institucion,anio,horas,documento_id
     ) values ($1,$2,$3,'curso','Curso base','Instituto Ejemplo',2024,10,$4)`,
    [FORM_BASE, TENANT_DEMO_ID, PROF_A1, DOC_TITULO_A1],
  );
}

export async function crearAppFormacion(): Promise<{
  app: INestApplication;
  driver: PgliteDriver;
  cerrar: () => Promise<void>;
}> {
  const base = await crearBaseDePrueba();
  await prepararEscenarioFormacion(base.driver);
  const prueba = await crearAppDePrueba({
    driver: base.driver,
    env: {
      THROTTLE_GLOBAL_POR_MINUTO: '100000',
      THROTTLE_AUTH_POR_MINUTO: '100000',
      THROTTLE_PUBLICO_POR_MINUTO: '100000',
    },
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
