import { aplicarMigraciones } from '../../src/database/migraciones/runner';
import { ErrorDeBaseDeDatos } from '../../src/database/errores-base-de-datos';
import { verificarRolSeguro } from '../../src/database/verificacion-rol';
import { crearBaseDePrueba, insertarTenantFicticio } from '../helpers';

const settingsNulas = { tenantId: null, userId: null, roles: [], profesionalId: null };

describe('PGlite driver y migraciones', () => {
  it('los settings locales no sobreviven al COMMIT', async () => {
    const { driver, cerrar } = await crearBaseDePrueba();
    try {
      const tenant = '10000000-0000-4000-8000-000000000099';
      await driver.transaccion({ ...settingsNulas, tenantId: tenant }, async (trx) => {
        const rows = await trx.query<{ valor: string }>(
          "select current_setting('app.current_tenant_id', true) as valor",
        );
        expect(rows[0].valor).toBe(tenant);
      });
      const rows = await driver.consultarComoAdministrador<{ valor: string | null }>(
        "select current_setting('app.current_tenant_id', true) as valor",
      );
      expect(rows[0].valor).not.toBe(tenant);
      expect(rows[0].valor === null || rows[0].valor === '').toBe(true);
    } finally {
      await cerrar();
    }
  });

  it('sin tenant en contexto RLS devuelve cero filas', async () => {
    const { driver, cerrar } = await crearBaseDePrueba();
    try {
      await insertarTenantFicticio(driver, {
        id: '10000000-0000-4000-8000-000000000010',
        slug: 'tenant-a',
        nombre: 'Tenant A',
      });
      const rows = await driver.transaccion(settingsNulas, (trx) =>
        trx.query('select id from public.tenants'),
      );
      expect(rows).toHaveLength(0);
    } finally {
      await cerrar();
    }
  });

  it('un insert cruzado de tenant es rechazado por RLS', async () => {
    const { driver, cerrar } = await crearBaseDePrueba();
    try {
      await insertarTenantFicticio(driver, {
        id: '10000000-0000-4000-8000-000000000011',
        slug: 'tenant-a',
        nombre: 'Tenant A',
      });
      await insertarTenantFicticio(driver, {
        id: '10000000-0000-4000-8000-000000000012',
        slug: 'tenant-b',
        nombre: 'Tenant B',
      });
      await expect(
        driver.transaccion(
          { ...settingsNulas, tenantId: '10000000-0000-4000-8000-000000000011' },
          (trx) =>
            trx.query(
              "insert into public.profesionales(tenant_id,nombre_completo,matricula) values('10000000-0000-4000-8000-000000000012','Profesional de prueba','MP-0001')",
            ),
        ),
      ).rejects.toMatchObject({ codigo: '42501' });
    } finally {
      await cerrar();
    }
  });

  it('current_roles y tiene_rol leen los settings locales', async () => {
    const { driver, cerrar } = await crearBaseDePrueba();
    try {
      const rows = await driver.transaccion(
        { tenantId: null, userId: null, roles: ['secretaria', 'tesoreria'], profesionalId: null },
        (trx) =>
          trx.query<{ roles: string[]; secretaria: boolean; presidencia: boolean }>(
            "select app.current_roles() as roles, app.tiene_rol('secretaria') as secretaria, app.tiene_rol('presidencia') as presidencia",
          ),
      );
      expect(rows[0]).toEqual({
        roles: ['secretaria', 'tesoreria'],
        secretaria: true,
        presidencia: false,
      });
    } finally {
      await cerrar();
    }
  });

  it('el runner de migraciones es idempotente', async () => {
    const { driver, cerrar } = await crearBaseDePrueba();
    try {
      await expect(aplicarMigraciones(driver)).resolves.toEqual([]);
    } finally {
      await cerrar();
    }
  });

  it('la verificación de rol seguro rechaza BYPASSRLS', async () => {
    const { driver, cerrar } = await crearBaseDePrueba();
    try {
      await driver.ejecutarComoAdministrador('alter role app_user bypassrls');
      await expect(verificarRolSeguro(driver)).rejects.toThrow(/BYPASSRLS/);
    } finally {
      await cerrar();
    }
  });

  it('normaliza errores de Postgres a ErrorDeBaseDeDatos', async () => {
    const { driver, cerrar } = await crearBaseDePrueba();
    try {
      await expect(
        driver.transaccion(settingsNulas, (trx) => trx.query('select * from no_existe')),
      ).rejects.toBeInstanceOf(ErrorDeBaseDeDatos);
    } finally {
      await cerrar();
    }
  });
});

describe('AuditoriaService base', () => {
  it('registra auditoría en contexto sistema sin actor ni request', async () => {
    const { driver, cerrar } = await crearBaseDePrueba();
    try {
      const tenantId = '10000000-0000-4000-8000-000000000013';
      await insertarTenantFicticio(driver, {
        id: tenantId,
        slug: 'tenant-auditoria',
        nombre: 'Tenant Auditoria',
      });
      const { AuditoriaService } = await import('../../src/modules/auditoria/auditoria.service');
      const { AuditoriaRepository } =
        await import('../../src/modules/auditoria/auditoria.repository');
      const service = new AuditoriaService(new AuditoriaRepository());
      const { TransactionRunner } = await import('../../src/database/transaction-runner');
      const runner = new TransactionRunner(driver);
      await runner.runSistema(tenantId, (trx) =>
        service.registrar(trx, {
          accion: 'profesional.importar',
          recursoTipo: 'profesional',
          recursoId: null,
          detalle: { cantidad: 1 },
        }),
      );
      const rows = await driver.consultarComoAdministrador<{
        tenant_id: string;
        actor_user_id: string | null;
        actor_roles: string[];
        request_id: string | null;
      }>('select tenant_id,actor_user_id,actor_roles,request_id from public.auditoria');
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        tenant_id: tenantId,
        actor_user_id: null,
        actor_roles: ['sistema'],
        request_id: null,
      });
    } finally {
      await cerrar();
    }
  });
});
