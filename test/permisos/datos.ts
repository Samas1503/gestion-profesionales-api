import { PgliteDriver } from '../../src/database/drivers/pglite.driver';
import { sincronizarPermisos } from '../../src/modules/permisos/sincronizar-permisos';
import { insertarTenantFicticio } from '../helpers/base-de-prueba';
import {
  TENANT_DEMO_B_ID,
  TENANT_DEMO_ID,
  USUARIOS_DEV,
} from '../../src/modules/auth/drivers/usuarios-dev';

function sqlTexto(valor: string): string {
  return `'${valor.replaceAll("'", "''")}'`;
}

export async function insertarUsuario(
  driver: PgliteDriver,
  e: { id: string; nombreVisible: string; estado?: string; email?: string },
): Promise<void> {
  await driver.ejecutarComoAdministrador(
    `insert into public.usuarios(id, auth_proveedor, email, nombre_visible, estado)
     values('${e.id}','dev',${e.email ? sqlTexto(e.email) : 'null'},${sqlTexto(e.nombreVisible)},'${e.estado ?? 'activo'}')
     on conflict (id) do nothing`,
  );
}

export async function insertarPertenencia(
  driver: PgliteDriver,
  e: { tenantId: string; userId: string; estadoValidacion?: string },
): Promise<void> {
  await driver.ejecutarComoAdministrador(
    `insert into public.usuario_institucion(tenant_id, user_id, estado_validacion)
     values('${e.tenantId}','${e.userId}','${e.estadoValidacion ?? 'validado'}')
     on conflict (tenant_id, user_id) do nothing`,
  );
}

export async function insertarMembresiaRol(
  driver: PgliteDriver,
  e: { tenantId: string; userId: string; rol: string },
): Promise<void> {
  await driver.ejecutarComoAdministrador(
    `insert into public.membresias(tenant_id, user_id, rol)
     values('${e.tenantId}','${e.userId}','${e.rol}')`,
  );
}

export const NOMBRES_FICTICIOS: Record<string, string> = {
  presidencia: 'Ana Ejemplo',
  secretaria: 'Bruno Ejemplo',
  tesoreria: 'Carla Ejemplo',
  'administrador-institucion': 'Dario Ejemplo',
  profesional: 'Elena Ejemplo',
  paciente: 'Fabio Ejemplo',
  'secretaria-b': 'Gabi Ejemplo',
  'pendiente-validacion': 'Hugo Ejemplo',
  'multi-tenant': 'Ines Ejemplo',
};

/**
 * Datos ficticios de permisos: sincroniza la MATRIZ, crea los dos tenants demo y
 * usuarios activos+validados con un rol cada uno. El usuario pendiente-validacion
 * tiene membresía de secretaria pero su validación está pendiente (y usuarios.estado pendiente).
 */
export async function prepararDatosPermisos(driver: PgliteDriver): Promise<void> {
  await sincronizarPermisos(driver);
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

  const delTenantDemo: [keyof typeof USUARIOS_DEV, string][] = [
    ['presidencia', 'presidencia'],
    ['secretaria', 'secretaria'],
    ['tesoreria', 'tesoreria'],
    ['administrador-institucion', 'administrador_institucion'],
    ['profesional', 'profesional'],
    ['paciente', 'paciente'],
  ];
  for (const [clave, rol] of delTenantDemo) {
    await insertarUsuario(driver, {
      id: USUARIOS_DEV[clave],
      nombreVisible: NOMBRES_FICTICIOS[clave] ?? 'Persona Ejemplo',
    });
    await insertarPertenencia(driver, { tenantId: TENANT_DEMO_ID, userId: USUARIOS_DEV[clave] });
    await insertarMembresiaRol(driver, {
      tenantId: TENANT_DEMO_ID,
      userId: USUARIOS_DEV[clave],
      rol,
    });
  }

  await insertarUsuario(driver, {
    id: USUARIOS_DEV['secretaria-b'],
    nombreVisible: NOMBRES_FICTICIOS['secretaria-b'],
  });
  await insertarPertenencia(driver, {
    tenantId: TENANT_DEMO_B_ID,
    userId: USUARIOS_DEV['secretaria-b'],
  });
  await insertarMembresiaRol(driver, {
    tenantId: TENANT_DEMO_B_ID,
    userId: USUARIOS_DEV['secretaria-b'],
    rol: 'secretaria',
  });

  await insertarUsuario(driver, {
    id: USUARIOS_DEV['multi-tenant'],
    nombreVisible: NOMBRES_FICTICIOS['multi-tenant'],
  });
  for (const tenantId of [TENANT_DEMO_ID, TENANT_DEMO_B_ID]) {
    await insertarPertenencia(driver, { tenantId, userId: USUARIOS_DEV['multi-tenant'] });
    await insertarMembresiaRol(driver, {
      tenantId,
      userId: USUARIOS_DEV['multi-tenant'],
      rol: 'secretaria',
    });
  }

  // Usuario con membresía pero sin validar: no obtiene sesión hasta la validación.
  await insertarUsuario(driver, {
    id: USUARIOS_DEV['pendiente-validacion'],
    nombreVisible: NOMBRES_FICTICIOS['pendiente-validacion'],
    estado: 'pendiente',
  });
  await insertarPertenencia(driver, {
    tenantId: TENANT_DEMO_ID,
    userId: USUARIOS_DEV['pendiente-validacion'],
    estadoValidacion: 'pendiente',
  });
  await insertarMembresiaRol(driver, {
    tenantId: TENANT_DEMO_ID,
    userId: USUARIOS_DEV['pendiente-validacion'],
    rol: 'secretaria',
  });
}
