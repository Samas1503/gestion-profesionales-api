import { DbDriver } from './db-driver';

export type RolDeConexion = {
  rolsuper: boolean;
  rolbypassrls: boolean;
  rol_conexion: string;
  es_neon_superuser: boolean;
};

type DriverConRolDeConexion = DbDriver & {
  consultarRolDeConexion?: () => Promise<RolDeConexion[]>;
};

function validarRol(rol: RolDeConexion | undefined, exigirAppUser: boolean): void {
  if (!rol) throw new Error('No se pudo verificar el rol de aplicación');
  if (rol.rolsuper || rol.rolbypassrls) {
    throw new Error('El rol de aplicación no puede ser superuser ni BYPASSRLS');
  }
  if (rol.es_neon_superuser) {
    throw new Error('El rol de aplicación no puede ser miembro de neon_superuser');
  }
  if (exigirAppUser && rol.rol_conexion !== 'app_user') {
    throw new Error('En producción la API debe conectarse con el rol app_user');
  }
}

export async function verificarRolSeguro(driver: DbDriver, exigirAppUser = false): Promise<void> {
  const consultarDirecto = (driver as DriverConRolDeConexion).consultarRolDeConexion;
  if (consultarDirecto) {
    validarRol((await consultarDirecto.call(driver))[0], exigirAppUser);
    return;
  }

  await driver.transaccion(
    { tenantId: null, userId: null, roles: [], profesionalId: null },
    async (trx) => {
      const rows = await trx.query<{
        rolsuper: boolean;
        rolbypassrls: boolean;
        current_user: string;
        es_neon_superuser: boolean;
      }>(
        `select r.rolsuper, r.rolbypassrls, current_user,
           exists (
             select 1 from pg_roles ns
             where ns.rolname = 'neon_superuser'
               and pg_has_role(current_user, ns.oid, 'member')
           ) as es_neon_superuser
         from pg_roles r
         where r.rolname = current_user`,
      );
      const rol = rows[0];
      validarRol(
        rol && {
          rolsuper: rol.rolsuper,
          rolbypassrls: rol.rolbypassrls,
          rol_conexion: rol.current_user,
          es_neon_superuser: rol.es_neon_superuser,
        },
        exigirAppUser,
      );
    },
  );
}
