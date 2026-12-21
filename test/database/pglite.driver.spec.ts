import { aplicarMigraciones } from '../../src/database/migraciones/runner';
import { ErrorTenantSinSchema } from '../../src/database/db-driver';
import { ErrorDeBaseDeDatos } from '../../src/database/errores-base-de-datos';
import { nombreSchemaTenant } from '../../src/database/provisionamiento/schema-nombre';
import { verificarRolSeguro } from '../../src/database/verificacion-rol';
import { crearBaseDePrueba, insertarTenantFicticio } from '../helpers';

const settingsNulas = { tenantId: null, userId: null, roles: [], profesionalId: null };
const sistemaEn = (tenantId: string) => ({
  tenantId,
  userId: null,
  roles: ['sistema'],
  profesionalId: null,
});

describe('PGlite driver y migraciones', () => {
  it('los settings locales no sobreviven al COMMIT', async () => {
    const { driver, cerrar } = await crearBaseDePrueba();
    try {
      const tenant = '10000000-0000-4000-8000-000000000099';
      await insertarTenantFicticio(driver, {
        id: tenant,
        slug: 'tenant-settings',
        nombre: 'Tenant Settings',
      });
      await driver.transaccion({ ...settingsNulas, tenantId: tenant }, async (trx) => {
        const rows = await trx.query<{ valor: string }>(
          "select current_setting('app.current_tenant_id', true) as valor",
        );
        expect(rows[0].valor).toBe(tenant);
      });
      const rows = await driver.consultarComoAdministrador<{
        valor: string | null;
        schema: string | null;
      }>(
        "select current_setting('app.current_tenant_id', true) as valor, current_setting('app.current_tenant_schema', true) as schema",
      );
      expect(rows[0].valor).not.toBe(tenant);
      expect(rows[0].valor === null || rows[0].valor === '').toBe(true);
      expect(rows[0].schema === null || rows[0].schema === '').toBe(true);
    } finally {
      await cerrar();
    }
  });

  it('los settings locales tampoco sobreviven al ROLLBACK', async () => {
    const { driver, cerrar } = await crearBaseDePrueba();
    try {
      const tenant = '10000000-0000-4000-8000-000000000098';
      await insertarTenantFicticio(driver, {
        id: tenant,
        slug: 'tenant-rollback',
        nombre: 'Tenant Rollback',
      });
      await expect(
        driver.transaccion({ ...settingsNulas, tenantId: tenant }, async (trx) => {
          const rows = await trx.query<{ valor: string }>(
            "select current_setting('app.current_tenant_id', true) as valor",
          );
          expect(rows[0].valor).toBe(tenant);
          throw new Error('falla de prueba');
        }),
      ).rejects.toThrow('falla de prueba');
      const rows = await driver.consultarComoAdministrador<{
        valor: string | null;
        schema: string | null;
      }>(
        "select current_setting('app.current_tenant_id', true) as valor, current_setting('app.current_tenant_schema', true) as schema",
      );
      expect(rows[0].valor === null || rows[0].valor === '').toBe(true);
      expect(rows[0].schema === null || rows[0].schema === '').toBe(true);
    } finally {
      await cerrar();
    }
  });

  it('sin tenant el search_path queda en app,public', async () => {
    const { driver, cerrar } = await crearBaseDePrueba();
    try {
      const rows = await driver.transaccion(settingsNulas, (trx) =>
        trx.query<{ sp: string; schema: string | null }>(
          "select current_setting('search_path') as sp, app.current_tenant_schema() as schema",
        ),
      );
      expect(rows[0].sp).toBe('app,public');
      expect(rows[0].schema).toBeNull();
    } finally {
      await cerrar();
    }
  });

  it('transacciones A/B/A resuelven el schema de cada tenant por separado', async () => {
    const { driver, cerrar } = await crearBaseDePrueba();
    try {
      const tenantA = '10000000-0000-4000-8000-000000000030';
      const tenantB = '10000000-0000-4000-8000-000000000031';
      const schemaA = nombreSchemaTenant(tenantA, 'tenant-aba-a');
      const schemaB = nombreSchemaTenant(tenantB, 'tenant-aba-b');
      await insertarTenantFicticio(driver, {
        id: tenantA,
        slug: 'tenant-aba-a',
        nombre: 'Tenant ABA A',
      });
      await insertarTenantFicticio(driver, {
        id: tenantB,
        slug: 'tenant-aba-b',
        nombre: 'Tenant ABA B',
      });
      await driver.ejecutarComoAdministrador(
        `insert into ${schemaA}.profesionales(tenant_id,nombre_completo,matricula)
         values('${tenantA}','Legajo Solo A','MP-ABA1')`,
      );

      const contexto = async (tenantId: string) =>
        (
          await driver.transaccion(sistemaEn(tenantId), (trx) =>
            trx.query<{ schema: string; sp: string; n: number }>(
              `select app.current_tenant_schema() as schema,
                      current_setting('search_path') as sp,
                      (select count(*)::int from profesionales) as n`,
            ),
          )
        )[0];

      const primero = await contexto(tenantA);
      expect(primero).toEqual({ schema: schemaA, sp: `${schemaA},app,public`, n: 1 });

      const segundo = await contexto(tenantB);
      expect(segundo).toEqual({ schema: schemaB, sp: `${schemaB},app,public`, n: 0 });

      // Vuelve a A sobre la misma conexión: el search_path anterior no contamina.
      const tercero = await contexto(tenantA);
      expect(tercero).toEqual({ schema: schemaA, sp: `${schemaA},app,public`, n: 1 });
    } finally {
      await cerrar();
    }
  });

  it('un tenant sin schema activo rechaza la transacción con ErrorTenantSinSchema', async () => {
    const { driver, cerrar } = await crearBaseDePrueba();
    try {
      const tenant = '10000000-0000-4000-8000-000000000032';
      // Tenant registrado en el control plane pero nunca provisionado.
      await driver.ejecutarComoAdministrador(
        `insert into public.tenants(id,slug,nombre,tipo,zona_horaria)
         values('${tenant}','tenant-sin-schema','Tenant Sin Schema','colegio','America/Argentina/Jujuy')`,
      );
      await expect(
        driver.transaccion({ ...settingsNulas, tenantId: tenant }, (trx) => trx.query('select 1')),
      ).rejects.toBeInstanceOf(ErrorTenantSinSchema);
      // El error no deja settings colgados.
      const rows = await driver.consultarComoAdministrador<{ valor: string | null }>(
        "select current_setting('app.current_tenant_id', true) as valor",
      );
      expect(rows[0].valor === null || rows[0].valor === '').toBe(true);
    } finally {
      await cerrar();
    }
  });

  it('un tenant suspendido no resuelve por slug ni expone membresías efectivas', async () => {
    const { driver, cerrar } = await crearBaseDePrueba();
    try {
      const tenant = '10000000-0000-4000-8000-000000000033';
      const usuario = '10000000-0000-4000-8000-000000000034';
      await insertarTenantFicticio(driver, {
        id: tenant,
        slug: 'tenant-suspendido',
        nombre: 'Tenant Suspendido',
      });
      await driver.ejecutarComoAdministrador(
        `insert into public.usuarios(id,auth_proveedor,email,nombre_visible,estado)
         values('${usuario}','dev','suspendido@example.invalid','Usuario Suspendido','activo');
         insert into public.usuario_institucion(tenant_id,user_id,estado_validacion)
         values('${tenant}','${usuario}','validado');
         insert into public.membresias(tenant_id,user_id,rol)
         values('${tenant}','${usuario}','secretaria');
         update public.tenants set estado_provisionamiento='suspendido' where id='${tenant}'`,
      );

      const resueltos = await driver.consultarComoAdministrador<{ id: string | null }>(
        'select app.tenant_id_por_slug($1) as id',
        ['tenant-suspendido'],
      );
      expect(resueltos[0].id).toBeNull();
      const membresias = await driver.consultarComoAdministrador<Record<string, unknown>>(
        'select * from app.membresias_de_usuario($1)',
        [usuario],
      );
      expect(membresias).toHaveLength(0);

      await driver.ejecutarComoAdministrador(
        `update public.tenants set estado_provisionamiento='activo' where id='${tenant}'`,
      );
      const reactivados = await driver.consultarComoAdministrador<{ id: string | null }>(
        'select app.tenant_id_por_slug($1) as id',
        ['tenant-suspendido'],
      );
      expect(reactivados[0].id).toBe(tenant);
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
      const tenantA = '10000000-0000-4000-8000-000000000011';
      const tenantB = '10000000-0000-4000-8000-000000000012';
      await insertarTenantFicticio(driver, {
        id: tenantA,
        slug: 'tenant-a',
        nombre: 'Tenant A',
      });
      await insertarTenantFicticio(driver, {
        id: tenantB,
        slug: 'tenant-b',
        nombre: 'Tenant B',
      });
      // app_user en la transacción del tenant A intenta escribir directamente
      // en el schema del tenant B: la política de aislamiento lo rechaza.
      const schemaB = nombreSchemaTenant(tenantB, 'tenant-b');
      await expect(
        driver.transaccion(sistemaEn(tenantA), (trx) =>
          trx.query(
            `insert into ${schemaB}.profesionales(tenant_id,nombre_completo,matricula)
             values('${tenantB}','Profesional de prueba','MP-0001')`,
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
      // ADR 0020: los eventos de negocio quedan en <schema>.auditoria; la
      // auditoría de plataforma (public.auditoria_plataforma) no recibe filas
      // de dominio.
      const schema = nombreSchemaTenant(tenantId, 'tenant-auditoria');
      const rows = await driver.consultarComoAdministrador<{
        tenant_id: string;
        actor_user_id: string | null;
        actor_roles: string[];
        request_id: string | null;
      }>(`select tenant_id,actor_user_id,actor_roles,request_id from ${schema}.auditoria`);
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        tenant_id: tenantId,
        actor_user_id: null,
        actor_roles: ['sistema'],
        request_id: null,
      });
      const plataforma = await driver.consultarComoAdministrador<{ n: string }>(
        `select count(*)::text as n from public.auditoria_plataforma`,
      );
      expect(Number(plataforma[0].n)).toBe(0);
    } finally {
      await cerrar();
    }
  });
});
