import { DbDriver } from './db-driver';

export async function verificarRolSeguro(driver: DbDriver): Promise<void> {
  await driver.transaccion(
    { tenantId: null, userId: null, roles: [], profesionalId: null },
    async (trx) => {
      const rows = await trx.query<{ rolsuper: boolean; rolbypassrls: boolean }>(
        'select rolsuper, rolbypassrls from pg_roles where rolname = current_user',
      );
      if (rows[0]?.rolsuper || rows[0]?.rolbypassrls) {
        throw new Error('El rol de aplicación no puede ser superuser ni BYPASSRLS');
      }
    },
  );
}
