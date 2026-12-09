import { crearBaseDePrueba, insertarTenantFicticio } from '../helpers';
import { borrarLogico, restaurar } from '../../src/database/borrado-logico';
import { PgliteDriver } from '../../src/database/drivers/pglite.driver';
import { secretoAleatorio } from '../helpers/secretos-de-prueba';

const TOKEN_PRUEBA = secretoAleatorio();

const TENANT = '10000000-0000-4000-8000-000000000020';
const USUARIO = '10000000-0000-4000-8000-000000000021';
const PROFESIONAL = '10000000-0000-4000-8000-000000000022';

const settings = (verEliminados: boolean) => ({
  tenantId: TENANT,
  userId: USUARIO,
  roles: ['secretaria'],
  profesionalId: null,
  verEliminados,
});

async function baseConProfesional() {
  const { driver, cerrar } = await crearBaseDePrueba();
  await insertarTenantFicticio(driver, {
    id: TENANT,
    slug: 'tenant-borrado',
    nombre: 'Tenant de prueba',
  });
  await driver.ejecutarComoAdministrador(
    `insert into public.profesionales(id,tenant_id,nombre_completo,matricula,estado_habilitacion)
     values('${PROFESIONAL}','${TENANT}','Ana Ejemplo','MP-0001','habilitado')`,
  );
  return { driver, cerrar };
}

async function visibleComoAppUser(driver: PgliteDriver, verEliminados: boolean): Promise<number> {
  const rows = await driver.transaccion(settings(verEliminados), (trx) =>
    trx.query(`select id from public.profesionales where id = '${PROFESIONAL}'`),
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
        `select eliminado_por::text as por, motivo_eliminacion as motivo from public.profesionales where id='${PROFESIONAL}'`,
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
        `select eliminado_en, eliminado_por, motivo_eliminacion from public.profesionales where id='${PROFESIONAL}'`,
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

  it.each([
    'membresias',
    'profesionales',
    'tipos_documento',
    'documentos',
    'credenciales',
    'contenidos',
    'pacientes',
    'historias_clinicas',
    'entradas_historia',
    'fichas_graficas',
    'movimientos',
    'cuotas',
  ])('DELETE físico como app_user da 42501 en %s', async (tabla) => {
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

  it('las tablas de la etapa 2 conservan el DELETE físico', async () => {
    const { driver, cerrar } = await baseConProfesional();
    try {
      for (const tabla of [
        'horarios',
        'bloqueos',
        'turnos',
        'notificaciones',
        'ocupaciones_agenda',
      ]) {
        await driver.transaccion(settings(false), (trx) =>
          trx.query(`delete from public.${tabla} where true`),
        );
      }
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
            `insert into public.profesionales(tenant_id,nombre_completo,matricula)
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
          `insert into public.profesionales(tenant_id,nombre_completo,matricula)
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
        `insert into public.tipos_documento(id,tenant_id,codigo,nombre)
         values('${tipo}','${TENANT}','DOC-PRUEBA','Documento de prueba')`,
      );
      await expect(
        driver.transaccion(settings(false), (trx) =>
          trx.query(
            `insert into public.tipos_documento(tenant_id,codigo,nombre)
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
          `insert into public.tipos_documento(tenant_id,codigo,nombre)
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
      const antes = await driver.transaccion(settings(false), (trx) =>
        trx.query<{ id: string }>("select app.tenant_id_por_slug('tenant-borrado') as id"),
      );
      expect(antes[0].id).toBe(TENANT);
      await driver.ejecutarComoAdministrador(
        `update public.tenants set eliminado_en = now() where id = '${TENANT}'`,
      );
      const despues = await driver.transaccion(settings(true), (trx) =>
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
      await driver.ejecutarComoAdministrador(
        `insert into public.credenciales(tenant_id,profesional_id,token_verificacion)
         values('${TENANT}','${PROFESIONAL}','${TOKEN_PRUEBA}')`,
      );
      const antes = await driver.transaccion(settings(false), (trx) =>
        trx.query(`select * from app.verificar_credencial('${TOKEN_PRUEBA}')`),
      );
      expect(antes).toHaveLength(1);
      await driver.ejecutarComoAdministrador(
        `update public.credenciales set eliminado_en = now() where token_verificacion = '${TOKEN_PRUEBA}'`,
      );
      const despues = await driver.transaccion(settings(true), (trx) =>
        trx.query(`select * from app.verificar_credencial('${TOKEN_PRUEBA}')`),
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
      const columnas = await driver.consultarComoAdministrador<{ column_name: string }>(
        `select column_name from information_schema.columns
         where table_schema = 'public' and table_name = 'auditoria'
           and column_name in ('eliminado_en','eliminado_por','motivo_eliminacion')`,
      );
      expect(columnas).toHaveLength(0);
      await expect(
        driver.transaccion(settings(false), (trx) =>
          trx.query('delete from public.auditoria where true'),
        ),
      ).rejects.toMatchObject({ codigo: '42501' });
    } finally {
      await cerrar();
    }
  });

  it('idempotencia y app.migraciones_aplicadas no tienen columnas de borrado', async () => {
    const { driver, cerrar } = await baseConProfesional();
    try {
      const columnas = await driver.consultarComoAdministrador<{ table_name: string }>(
        `select table_name from information_schema.columns
         where table_schema in ('public','app')
           and table_name in ('idempotencia','migraciones_aplicadas')
           and column_name = 'eliminado_en'`,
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
        `select app.habilitar_borrado_logico('public.profesionales')`,
      );
      await driver.ejecutarComoAdministrador(
        `select app.habilitar_borrado_logico('public.profesionales')`,
      );
      const politicas = await driver.consultarComoAdministrador<{ polname: string }>(
        `select polname from pg_policy where polrelid = 'public.profesionales'::regclass and polname = 'profesionales_vigentes'`,
      );
      expect(politicas).toHaveLength(1);
    } finally {
      await cerrar();
    }
  });
});
