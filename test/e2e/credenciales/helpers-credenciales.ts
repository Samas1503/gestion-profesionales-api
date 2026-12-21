import { INestApplication } from '@nestjs/common';
import { PgliteDriver } from '../../../src/database/drivers/pglite.driver';
import { nombreSchemaTenant } from '../../../src/database/provisionamiento/schema-nombre';
import { hashTokenVerificacion } from '../../../src/modules/credenciales/services/credenciales.service';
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

export const PROF_A1 = '31000000-0000-4000-8000-000000000001';
export const PROF_A2 = '31000000-0000-4000-8000-000000000002';
export const PROF_A3 = '31000000-0000-4000-8000-000000000003';
export const PROF_B1 = '31000000-0000-4000-8000-000000000101';
export const CRED_A3 = '61000000-0000-4000-8000-000000000003';
export const TOKEN_A3 = 't'.repeat(43);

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

async function membresia(
  driver: PgliteDriver,
  e: { tenantId: string; userId: string; rol: string },
): Promise<void> {
  await q(driver, 'insert into public.membresias(tenant_id,user_id,rol) values($1,$2,$3)', [
    e.tenantId,
    e.userId,
    e.rol,
  ]);
}

async function insertarProfesional(
  driver: PgliteDriver,
  e: {
    id: string;
    tenantId: string;
    userId?: string | null;
    nombreCompleto: string;
    matricula: string;
    estado: string;
    fotoUrl?: string | null;
  },
): Promise<void> {
  // `profesionales` es tabla del schema tenant (ADR 0020); el nombre sale del
  // tenantId validado por nombreSchemaTenant, seguro para interpolar.
  await q(
    driver,
    `insert into ${schemaDeTenant(e.tenantId)}.profesionales(
       id, tenant_id, user_id, nombre_completo, matricula, estado_habilitacion, datos, foto_url
     ) values ($1,$2,$3,$4,$5,$6,'{}'::jsonb,$7)`,
    [
      e.id,
      e.tenantId,
      e.userId ?? null,
      e.nombreCompleto,
      e.matricula,
      e.estado,
      e.fotoUrl ?? null,
    ],
  );
}

/**
 * Credencial creada directo por el fixture: inserta la fila en el schema
 * tenant y el índice público de ruteo (sha256 del token en
 * public.ruteo_credenciales), igual que hace la emisión real dentro de la
 * misma transacción (ADR 0020). Sin la entrada de ruteo la verificación
 * pública no podría ubicar el tenant del token.
 */
async function insertarCredencial(
  driver: PgliteDriver,
  e: { id: string; tenantId: string; profesionalId: string; token: string },
): Promise<void> {
  await q(
    driver,
    `insert into ${schemaDeTenant(e.tenantId)}.credenciales(
       id, tenant_id, profesional_id, token_verificacion
     ) values ($1,$2,$3,$4)`,
    [e.id, e.tenantId, e.profesionalId, e.token],
  );
  await q(
    driver,
    `insert into public.ruteo_credenciales(token_hash, tenant_id, credencial_id)
     values ($1,$2,$3)`,
    [hashTokenVerificacion(e.token), e.tenantId, e.id],
  );
}

/**
 * Datos ficticios del módulo de credenciales. El tenant demo tiene la base de
 * verificación configurada; el tenant demo-b queda sin ella para el caso 422.
 */
export async function prepararEscenarioCredenciales(driver: PgliteDriver): Promise<void> {
  await sincronizarPermisos(driver);
  // ADR 0020: insertarTenantFicticio crea el tenant en public.tenants,
  // provisiona su schema tenant_<slug_seguro>_<uuid12> y deja la configuración recibida en
  // <schema>.configuracion.datos (de ahí lee urlVerificacionBase el service).
  await insertarTenantFicticio(driver, {
    id: TENANT_DEMO_ID,
    slug: 'colegio-podologos-jujuy',
    nombre: 'Colegio Demo',
    configuracion: { credencial: { urlVerificacionBase: 'http://localhost:3000/verificar' } },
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
    ['profesional-sin-legajo', 'profesional'],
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
    await membresia(driver, { tenantId: TENANT_DEMO_ID, userId: USUARIOS_DEV[clave], rol });
  }
  await insertarUsuarioValidado(driver, {
    tenantId: TENANT_DEMO_B_ID,
    userId: USUARIOS_DEV['secretaria-b'],
    nombre: 'Gabi Ejemplo',
  });
  await membresia(driver, {
    tenantId: TENANT_DEMO_B_ID,
    userId: USUARIOS_DEV['secretaria-b'],
    rol: 'secretaria',
  });

  await insertarProfesional(driver, {
    id: PROF_A1,
    tenantId: TENANT_DEMO_ID,
    userId: USUARIOS_DEV.profesional,
    nombreCompleto: 'Ana Ejemplo',
    matricula: 'MP-0001',
    estado: 'habilitado',
    fotoUrl: 'http://localhost:3000/fotos/ana-ejemplo.jpg',
  });
  await insertarProfesional(driver, {
    id: PROF_A2,
    tenantId: TENANT_DEMO_ID,
    nombreCompleto: 'Bruno Ficticio',
    matricula: 'MP-0002',
    estado: 'pendiente',
  });
  await insertarProfesional(driver, {
    id: PROF_A3,
    tenantId: TENANT_DEMO_ID,
    nombreCompleto: 'Carla Muestra',
    matricula: 'MP-0003',
    estado: 'no_habilitado',
  });
  await insertarProfesional(driver, {
    id: PROF_B1,
    tenantId: TENANT_DEMO_B_ID,
    nombreCompleto: 'Dario Ejemplo',
    matricula: 'MP-0101',
    estado: 'habilitado',
  });

  // Tipos obligatorios del tenant demo. A1/A2 están completos y aprobados;
  // A3 solo tiene el título presentado en revisión, así la emisión debe bloquearse.
  await q(
    driver,
    `insert into ${SCHEMA_A}.tipos_documento(id,tenant_id,codigo,nombre,obligatorio)
     values
       ('41000000-0000-4000-8000-000000000001',$1,'titulo','Título habilitante',true),
       ('41000000-0000-4000-8000-000000000002',$1,'documento_identidad','Documento de identidad',true)`,
    [TENANT_DEMO_ID],
  );
  await q(
    driver,
    `insert into ${SCHEMA_A}.documentos(id,tenant_id,profesional_id,tipo_documento_id,estado,presentado_en)
     values
       ('51000000-0000-4000-8000-000000000001',$1,$2,'41000000-0000-4000-8000-000000000001','aprobado',now()),
       ('51000000-0000-4000-8000-000000000002',$1,$2,'41000000-0000-4000-8000-000000000002','aprobado',now()),
       ('51000000-0000-4000-8000-000000000003',$1,$3,'41000000-0000-4000-8000-000000000001','aprobado',now()),
       ('51000000-0000-4000-8000-000000000004',$1,$3,'41000000-0000-4000-8000-000000000002','aprobado',now()),
       ('51000000-0000-4000-8000-000000000005',$1,$4,'41000000-0000-4000-8000-000000000001','presentado',now())`,
    [TENANT_DEMO_ID, PROF_A1, PROF_A2, PROF_A3],
  );

  // Credencial vigente de una profesional no habilitada (HU-1.9) y de PROF_B1 (para el 422).
  await insertarCredencial(driver, {
    id: CRED_A3,
    tenantId: TENANT_DEMO_ID,
    profesionalId: PROF_A3,
    token: TOKEN_A3,
  });
  // Credencial vigente de PROF_A1: la ve el profesional en /yo/credencial (HU-1.15).
  await insertarCredencial(driver, {
    id: '61000000-0000-4000-8000-000000000001',
    tenantId: TENANT_DEMO_ID,
    profesionalId: PROF_A1,
    token: 'a'.repeat(43),
  });
  await insertarCredencial(driver, {
    id: '61000000-0000-4000-8000-000000000101',
    tenantId: TENANT_DEMO_B_ID,
    profesionalId: PROF_B1,
    token: 'b'.repeat(43),
  });
}

export async function crearAppCredenciales(): Promise<{
  app: INestApplication;
  driver: PgliteDriver;
  cerrar: () => Promise<void>;
}> {
  const base = await crearBaseDePrueba();
  await prepararEscenarioCredenciales(base.driver);
  const prueba = await crearAppDePrueba({
    driver: base.driver,
    env: {
      THROTTLE_GLOBAL_POR_MINUTO: '100000',
      THROTTLE_AUTH_POR_MINUTO: '100000',
      THROTTLE_VERIFICACION_POR_MINUTO: '100000',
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

/** Cantidad de credenciales vigentes de un profesional, leída como administrador. */
export async function contarVigentes(
  driver: PgliteDriver,
  profesionalId: string,
  tenantId: string = TENANT_DEMO_ID,
): Promise<number> {
  const filas = await driver.consultarComoAdministrador<{ n: string }>(
    `select count(*)::text as n from ${schemaDeTenant(tenantId)}.credenciales
     where profesional_id = $1 and revocada_en is null`,
    [profesionalId],
  );
  return Number(filas[0].n);
}

export async function contarCredenciales(
  driver: PgliteDriver,
  profesionalId: string,
  tenantId: string = TENANT_DEMO_ID,
): Promise<number> {
  const filas = await driver.consultarComoAdministrador<{ n: string }>(
    `select count(*)::text as n from ${schemaDeTenant(tenantId)}.credenciales
     where profesional_id = $1`,
    [profesionalId],
  );
  return Number(filas[0].n);
}

export async function revocadaEnDe(
  driver: PgliteDriver,
  credencialId: string,
  tenantId: string = TENANT_DEMO_ID,
): Promise<unknown> {
  const filas = await driver.consultarComoAdministrador<{ revocada_en: unknown }>(
    `select revocada_en from ${schemaDeTenant(tenantId)}.credenciales where id = $1`,
    [credencialId],
  );
  return filas[0]?.revocada_en ?? null;
}
