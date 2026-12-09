import { PgliteDriver } from '../../../src/database/drivers/pglite.driver';
import { insertarMembresia, insertarTenantFicticio } from '../../helpers';
import {
  TENANT_DEMO_ID,
  TENANT_DEMO_B_ID,
  USUARIOS_DEV,
} from '../../../src/modules/auth/drivers/usuarios-dev';

/**
 * Replica insertarDatosAuthDePrueba pero completa primero la pertenencia:
 * la membresía ahora exige (tenant_id, user_id) en usuario_institucion por FK
 * compuesta, y la pertenencia exige el tenant y el usuario. Datos ficticios.
 */
export async function insertarDatosAuthCompletos(driver: PgliteDriver): Promise<void> {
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

  const enTenantA = [
    USUARIOS_DEV.presidencia,
    USUARIOS_DEV.secretaria,
    USUARIOS_DEV.tesoreria,
    USUARIOS_DEV['administrador-institucion'],
    USUARIOS_DEV.profesional,
    USUARIOS_DEV['profesional-sin-legajo'],
    USUARIOS_DEV.paciente,
    USUARIOS_DEV['multi-tenant'],
  ] as const;
  const enTenantB = [USUARIOS_DEV['multi-tenant'], USUARIOS_DEV['secretaria-b']] as const;
  const todos = [...new Set([...enTenantA, ...enTenantB])];
  let indice = 0;
  for (const userId of todos) {
    indice += 1;
    await driver.ejecutarComoAdministrador(
      `insert into public.usuarios(id, auth_proveedor, email, nombre_visible, estado)
       values('${userId}', 'dev', null, 'Usuario Ficticio ${indice}', 'activo')`,
    );
  }
  for (const userId of enTenantA) {
    await driver.ejecutarComoAdministrador(
      `insert into public.usuario_institucion(tenant_id, user_id, estado_validacion) values('${TENANT_DEMO_ID}', '${userId}', 'validado')`,
    );
  }
  for (const userId of enTenantB) {
    await driver.ejecutarComoAdministrador(
      `insert into public.usuario_institucion(tenant_id, user_id, estado_validacion) values('${TENANT_DEMO_B_ID}', '${userId}', 'validado')`,
    );
  }

  for (const [rol, usuario] of [
    ['presidencia', USUARIOS_DEV.presidencia],
    ['secretaria', USUARIOS_DEV.secretaria],
    ['tesoreria', USUARIOS_DEV.tesoreria],
    ['administrador_institucion', USUARIOS_DEV['administrador-institucion']],
    ['profesional', USUARIOS_DEV.profesional],
    ['profesional', USUARIOS_DEV['profesional-sin-legajo']],
    ['paciente', USUARIOS_DEV.paciente],
  ] as const)
    await insertarMembresia(driver, { tenantId: TENANT_DEMO_ID, userId: usuario, rol });
  await insertarMembresia(driver, {
    tenantId: TENANT_DEMO_ID,
    userId: USUARIOS_DEV['multi-tenant'],
    rol: 'secretaria',
  });
  await insertarMembresia(driver, {
    tenantId: TENANT_DEMO_B_ID,
    userId: USUARIOS_DEV['multi-tenant'],
    rol: 'secretaria',
  });
  await insertarMembresia(driver, {
    tenantId: TENANT_DEMO_B_ID,
    userId: USUARIOS_DEV['secretaria-b'],
    rol: 'secretaria',
  });
}
