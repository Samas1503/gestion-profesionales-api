import { createHash } from 'node:crypto';
import { crearBaseDePrueba, insertarTenantFicticio } from '../helpers';
import { borrarLogico, restaurar } from '../../src/database/borrado-logico';
import { PgliteDriver } from '../../src/database/drivers/pglite.driver';
import { nombreSchemaTenant } from '../../src/database/provisionamiento/schema-nombre';
import { secretoAleatorio } from '../helpers/secretos-de-prueba';

const TOKEN_PRUEBA = secretoAleatorio();

const TENANT = '10000000-0000-4000-8000-000000000020';
const USUARIO = '10000000-0000-4000-8000-000000000021';
const PROFESIONAL = '10000000-0000-4000-8000-000000000022';
const CREDENCIAL = '10000000-0000-4000-8000-000000000024';

// Schema determinístico del tenant (ADR 0020): tenant_<slug_seguro>_<uuid12>. Las tablas de
// negocio viven ahí; el control plane queda en public.* explícito.
const SCHEMA = nombreSchemaTenant(TENANT, 'tenant-borrado');

// sha256 hex del token opaco del QR: replica hashTokenVerificacion del módulo
// de credenciales; es lo único que guarda el índice público de ruteo.
const hashTokenVerificacion = (token: string): string =>
  createHash('sha256').update(token).digest('hex');

const settings = (verEliminados: boolean) => ({
  tenantId: TENANT,
  userId: USUARIO,
  roles: ['secretaria'],
  profesionalId: null,
  verEliminados,
});

const settingsSinTenant = {
  tenantId: null,
  userId: null,
  roles: [],
  profesionalId: null,
};

async function baseConProfesional() {
  const { driver, cerrar } = await crearBaseDePrueba();
  await insertarTenantFicticio(driver, {
    id: TENANT,
    slug: 'tenant-borrado',
    nombre: 'Tenant de prueba',
  });
  await driver.ejecutarComoAdministrador(
    `insert into ${SCHEMA}.profesionales(id,tenant_id,nombre_completo,matricula,estado_habilitacion)
     values('${PROFESIONAL}','${TENANT}','Ana Ejemplo','MP-0001','habilitado')`,
  );
  return { driver, cerrar };
}

async function visibleComoAppUser(driver: PgliteDriver, verEliminados: boolean): Promise<number> {
  const rows = await driver.transaccion(settings(verEliminados), (trx) =>
    trx.query(`select id from profesionales where id = '${PROFESIONAL}'`),
  );
  return rows.length;
}

describe('Borrado lógico', () => {
  it('borrar oculta la fila a app_user y con verEliminados se sigue viendo', async () => {
    const { driver, cerrar } = await baseConProfesional();
    try {
      expect(await visibleComoAppUser(driver, false)).toBe(1);
      await driver.transaccion(settings(true), (trx) =>
        borrarLogico(trx, {
          tabla: 'profesionales',
          id: PROFESIONAL,
          tenantId: TENANT,
          motivo: 'Baja de prueba',
          userId: USUARIO,
        }),
      );
      expect(await visibleComoAppUser(driver, false)).toBe(0);
      expect(await visibleComoAppUser(driver, true)).toBe(1);
      const filas = await driver.consultarComoAdministrador<{
        por: string;
        motivo: string;
      }>(
        `select eliminado_por::text as por, motivo_eliminacion as motivo from ${SCHEMA}.profesionales where id='${PROFESIONAL}'`,
      );
      expect(filas[0].por).toBe(USUARIO);
      expect(filas[0].motivo).toBe('Baja de prueba');
    } finally {
      await cerrar();
    }
  });

  it('restaurar devuelve la fila y limpia las columnas de borrado', async () => {
    const { driver, cerrar } = await baseConProfesional();
    try {
      await driver.transaccion(settings(true), async (trx) => {
        await borrarLogico(trx, {
          tabla: 'profesionales',
          id: PROFESIONAL,
          tenantId: TENANT,
          userId: USUARIO,
        });
        await restaurar(trx, { tabla: 'profesionales', id: PROFESIONAL, tenantId: TENANT });
      });
      expect(await visibleComoAppUser(driver, false)).toBe(1);
      const filas = await driver.consultarComoAdministrador<{ eliminado_en: string | null }>(
        `select eliminado_en, eliminado_por, motivo_eliminacion from ${SCHEMA}.profesionales where id='${PROFESIONAL}'`,
      );
      expect(filas[0].eliminado_en).toBeNull();
    } finally {
      await cerrar();
    }
  });

  it('restaurar una fila vigente da NO_ESTA_ELIMINADO', async () => {
    const { driver, cerrar } = await baseConProfesional();
    try {
      await expect(
        driver.transaccion(settings(true), (trx) =>
          restaurar(trx, { tabla: 'profesionales', id: PROFESIONAL, tenantId: TENANT }),
        ),
      ).rejects.toMatchObject({ codigo: 'NO_ESTA_ELIMINADO' });
    } finally {
      await cerrar();
    }
  });

  it('borrar una fila inexistente da NO_ENCONTRADO', async () => {
    const { driver, cerrar } = await baseConProfesional();
    try {
      await expect(
        driver.transaccion(settings(true), (trx) =>
          borrarLogico(trx, {
            tabla: 'profesionales',
            id: '10000000-0000-4000-8000-0000000000ff',
            tenantId: TENANT,
            userId: USUARIO,
          }),
        ),
      ).rejects.toMatchObject({ codigo: 'NO_ENCONTRADO' });
    } finally {
      await cerrar();
    }
  });

  it('restaurar sin verEliminados falla', async () => {
    const { driver, cerrar } = await baseConProfesional();
    try {
      await driver.transaccion(settings(true), (trx) =>
        borrarLogico(trx, {
          tabla: 'profesionales',
          id: PROFESIONAL,
          tenantId: TENANT,
          userId: USUARIO,
        }),
      );
      await expect(
        driver.transaccion(settings(false), (trx) =>
          restaurar(trx, { tabla: 'profesionales', id: PROFESIONAL, tenantId: TENANT }),
        ),
      ).rejects.toThrow();
      // Sigue oculta: la restauración no se aplicó.
      expect(await visibleComoAppUser(driver, false)).toBe(0);
    } finally {
      await cerrar();
    }
  });

  it('borrar sin verEliminados es rechazado por la política de vigentes', async () => {
    const { driver, cerrar } = await baseConProfesional();
    try {
      await expect(
        driver.transaccion(settings(false), (trx) =>
          borrarLogico(trx, {
            tabla: 'profesionales',
            id: PROFESIONAL,
            tenantId: TENANT,
            userId: USUARIO,
          }),
        ),
      ).rejects.toThrow();
      expect(await visibleComoAppUser(driver, false)).toBe(1);
    } finally {
      await cerrar();
    }
  });

  // Whitelist vigente (TABLAS_TENANT_CON_BORRADO_LOGICO): solo las tablas del
  // template tenant actual. Las de etapas futuras (agenda, historia clínica,
  // finanzas) no existen en el template y no se listan.
  it.each([
    'profesionales',
    'profesionales_datos_personales',
    'formaciones',
    'tipos_documento',
    'documentos',
    'credenciales',
    'contenidos',
  ])('DELETE físico como app_user da 42501 en %s', async (tabla) => {
    const { driver, cerrar } = await baseConProfesional();
    try {
      await expect(
        driver.transaccion(settings(false), (trx) => trx.query(`delete from ${tabla} where true`)),
      ).rejects.toMatchObject({ codigo: '42501' });
    } finally {
      await cerrar();
    }
  });

  // Tablas tenant sin borrado lógico: tampoco tienen DELETE para app_user.
  it.each(['auditoria', 'validaciones_registro_usuario', 'configuracion'])(
    'DELETE físico como app_user da 42501 en %s del tenant',
    async (tabla) => {
      const { driver, cerrar } = await baseConProfesional();
      try {
        await expect(
          driver.transaccion(settings(false), (trx) =>
            trx.query(`delete from ${tabla} where true`),
          ),
        ).rejects.toMatchObject({ codigo: '42501' });
      } finally {
        await cerrar();
      }
    },
  );

  // Control plane: todas las tablas de public tienen el DELETE revocado para
  // app_user (borrado lógico donde aplica, catálogos y auditoría siempre).
  it.each([
    'roles',
    'permisos',
    'rol_permiso',
    'usuarios',
    'usuario_institucion',
    'membresias',
    'roles_plataforma',
    'auditoria_plataforma',
  ])('DELETE físico como app_user da 42501 en public.%s', async (tabla) => {
    const { driver, cerrar } = await baseConProfesional();
    try {
      await expect(
        driver.transaccion(settings(false), (trx) =>
          trx.query(`delete from public.${tabla} where true`),
        ),
      ).rejects.toMatchObject({ codigo: '42501' });
    } finally {
      await cerrar();
    }
  });

  it('tenants tampoco admite DELETE físico para app_user', async () => {
    const { driver, cerrar } = await baseConProfesional();
    try {
      await expect(
        driver.transaccion(settings(false), (trx) =>
          trx.query('delete from public.tenants where true'),
        ),
      ).rejects.toMatchObject({ codigo: '42501' });
    } finally {
      await cerrar();
    }
  });

  it('recrear una matrícula borrada funciona y con el original vigente da 23505', async () => {
    const { driver, cerrar } = await baseConProfesional();
    try {
      // Con el original vigente, el duplicado se rechaza.
      await expect(
        driver.transaccion(settings(false), (trx) =>
          trx.query(
            `insert into profesionales(tenant_id,nombre_completo,matricula)
             values('${TENANT}','Otra Persona de Ejemplo','MP-0001')`,
          ),
        ),
      ).rejects.toMatchObject({ codigo: '23505' });
      // Después del borrado lógico, la matrícula se puede recrear.
      await driver.transaccion(settings(true), (trx) =>
        borrarLogico(trx, {
          tabla: 'profesionales',
          id: PROFESIONAL,
          tenantId: TENANT,
          userId: USUARIO,
        }),
      );
      await driver.transaccion(settings(false), (trx) =>
        trx.query(
          `insert into profesionales(tenant_id,nombre_completo,matricula)
           values('${TENANT}','Otra Persona de Ejemplo','MP-0001')`,
        ),
      );
    } finally {
      await cerrar();
    }
  });

  it('recrear un código de tipo de documento borrado funciona y vigente da 23505', async () => {
    const { driver, cerrar } = await baseConProfesional();
    try {
      const tipo = '10000000-0000-4000-8000-000000000023';
      await driver.ejecutarComoAdministrador(
        `insert into ${SCHEMA}.tipos_documento(id,tenant_id,codigo,nombre)
         values('${tipo}','${TENANT}','DOC-PRUEBA','Documento de prueba')`,
      );
      await expect(
        driver.transaccion(settings(false), (trx) =>
          trx.query(
            `insert into tipos_documento(tenant_id,codigo,nombre)
             values('${TENANT}','DOC-PRUEBA','Otro documento de prueba')`,
          ),
        ),
      ).rejects.toMatchObject({ codigo: '23505' });
      await driver.transaccion(settings(true), (trx) =>
        borrarLogico(trx, {
          tabla: 'tipos_documento',
          id: tipo,
          tenantId: TENANT,
          userId: USUARIO,
        }),
      );
      await driver.transaccion(settings(false), (trx) =>
        trx.query(
          `insert into tipos_documento(tenant_id,codigo,nombre)
           values('${TENANT}','DOC-PRUEBA','Otro documento de prueba')`,
        ),
      );
    } finally {
      await cerrar();
    }
  });

  it('tenant_id_por_slug no devuelve un tenant borrado', async () => {
    const { driver, cerrar } = await baseConProfesional();
    try {
      // La resolución por slug es del control plane: corre sin schema tenant.
      const antes = await driver.transaccion(settingsSinTenant, (trx) =>
        trx.query<{ id: string }>("select app.tenant_id_por_slug('tenant-borrado') as id"),
      );
      expect(antes[0].id).toBe(TENANT);
      await driver.ejecutarComoAdministrador(
        `update public.tenants set eliminado_en = now() where id = '${TENANT}'`,
      );
      const despues = await driver.transaccion(settingsSinTenant, (trx) =>
        trx.query<{ id: string | null }>("select app.tenant_id_por_slug('tenant-borrado') as id"),
      );
      expect(despues[0]?.id ?? null).toBeNull();
    } finally {
      await cerrar();
    }
  });

  it('verificar_credencial no devuelve una credencial borrada', async () => {
    const { driver, cerrar } = await baseConProfesional();
    try {
      // Credencial en el schema tenant + su índice público de ruteo
      // (hash -> tenant), como en la emisión real.
      await driver.ejecutarComoAdministrador(
        `insert into ${SCHEMA}.credenciales(id,tenant_id,profesional_id,token_verificacion)
         values('${CREDENCIAL}','${TENANT}','${PROFESIONAL}','${TOKEN_PRUEBA}')`,
      );
      await driver.ejecutarComoAdministrador(
        `insert into public.ruteo_credenciales(token_hash,tenant_id,credencial_id)
         values('${hashTokenVerificacion(TOKEN_PRUEBA)}','${TENANT}','${CREDENCIAL}')`,
      );
      const ruteo = await driver.transaccion(settingsSinTenant, (trx) =>
        trx.query<{ tenant_id: string }>(
          'select tenant_id from public.ruteo_credenciales where token_hash = $1 and revocado_en is null',
          [hashTokenVerificacion(TOKEN_PRUEBA)],
        ),
      );
      expect(ruteo.map((r) => r.tenant_id)).toEqual([TENANT]);
      const antes = await driver.transaccion(settings(false), (trx) =>
        trx.query(`select * from verificar_credencial('${TOKEN_PRUEBA}')`),
      );
      expect(antes).toHaveLength(1);
      await driver.ejecutarComoAdministrador(
        `update ${SCHEMA}.credenciales set eliminado_en = now() where token_verificacion = '${TOKEN_PRUEBA}'`,
      );
      const despues = await driver.transaccion(settings(true), (trx) =>
        trx.query(`select * from verificar_credencial('${TOKEN_PRUEBA}')`),
      );
      expect(despues).toHaveLength(0);
    } finally {
      await cerrar();
    }
  });

  it('membresias_de_usuario no devuelve una membresía borrada', async () => {
    const { driver, cerrar } = await baseConProfesional();
    try {
      await driver.ejecutarComoAdministrador(
        `insert into public.usuarios(id,auth_proveedor,nombre_visible,estado) values('${USUARIO}','dev','Usuario Ejemplo','activo');
         insert into public.usuario_institucion(tenant_id,user_id,estado_validacion) values('${TENANT}','${USUARIO}','validado');
         insert into public.membresias(tenant_id,user_id,rol) values('${TENANT}','${USUARIO}','secretaria')`,
      );
      const antes = await driver.transaccion(settings(false), (trx) =>
        trx.query(`select * from app.membresias_de_usuario('${USUARIO}')`),
      );
      expect(antes).toHaveLength(1);
      await driver.ejecutarComoAdministrador(
        `update public.membresias set eliminado_en = now() where user_id = '${USUARIO}'`,
      );
      const despues = await driver.transaccion(settings(true), (trx) =>
        trx.query(`select * from app.membresias_de_usuario('${USUARIO}')`),
      );
      expect(despues).toHaveLength(0);
    } finally {
      await cerrar();
    }
  });

  it('auditoria sigue sin columnas de borrado y con DELETE revocado', async () => {
    const { driver, cerrar } = await baseConProfesional();
    try {
      // La auditoría vive en <schema>.auditoria (negocio) y
      // public.auditoria_plataforma (plataforma): ninguna tiene borrado lógico.
      const columnas = await driver.consultarComoAdministrador<{ column_name: string }>(
        `select column_name from information_schema.columns
         where ((table_schema = '${SCHEMA}' and table_name = 'auditoria')
            or (table_schema = 'public' and table_name = 'auditoria_plataforma'))
           and column_name in ('eliminado_en','eliminado_por','motivo_eliminacion')`,
      );
      expect(columnas).toHaveLength(0);
      await expect(
        driver.transaccion(settings(false), (trx) => trx.query('delete from auditoria where true')),
      ).rejects.toMatchObject({ codigo: '42501' });
      await expect(
        driver.transaccion(settings(false), (trx) =>
          trx.query('delete from public.auditoria_plataforma where true'),
        ),
      ).rejects.toMatchObject({ codigo: '42501' });
    } finally {
      await cerrar();
    }
  });

  it('idempotencia y los registros de migraciones no tienen columnas de borrado', async () => {
    const { driver, cerrar } = await baseConProfesional();
    try {
      // <schema>.idempotencia es caché técnica (DELETE físico permitido) y las
      // pistas app.migraciones_globales / app.migraciones_tenant son append-only.
      const columnas = await driver.consultarComoAdministrador<{ table_name: string }>(
        `select table_name from information_schema.columns
         where column_name = 'eliminado_en'
           and (
             (table_schema = 'app' and table_name in ('migraciones_globales','migraciones_tenant'))
             or (table_schema = '${SCHEMA}' and table_name = 'idempotencia')
           )`,
      );
      expect(columnas).toHaveLength(0);
    } finally {
      await cerrar();
    }
  });

  it('habilitar_borrado_logico es idempotente', async () => {
    const { driver, cerrar } = await baseConProfesional();
    try {
      await driver.ejecutarComoAdministrador(
        `select app.habilitar_borrado_logico('${SCHEMA}.profesionales')`,
      );
      await driver.ejecutarComoAdministrador(
        `select app.habilitar_borrado_logico('${SCHEMA}.profesionales')`,
      );
      const politicas = await driver.consultarComoAdministrador<{ polname: string }>(
        `select polname from pg_policy where polrelid = '${SCHEMA}.profesionales'::regclass and polname = 'profesionales_vigentes'`,
      );
      expect(politicas).toHaveLength(1);
    } finally {
      await cerrar();
    }
  });
});
