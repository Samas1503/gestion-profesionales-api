import { INestApplication } from '@nestjs/common';
import { PgliteDriver } from '../../../src/database/drivers/pglite.driver';
import { sincronizarPermisos } from '../../../src/modules/permisos/sincronizar-permisos';
import {
  TENANT_DEMO_B_ID,
  TENANT_DEMO_ID,
  USUARIOS_DEV,
  type ClaveUsuarioDev,
} from '../../../src/modules/auth/drivers/usuarios-dev';
import { crearBaseDePrueba } from '../../helpers/base-de-prueba';
import { crearAppDePrueba } from '../../helpers/app-de-prueba';

export const PROF_A1 = '30000000-0000-4000-8000-000000000001';
export const PROF_A2 = '30000000-0000-4000-8000-000000000002';
export const PROF_A3 = '30000000-0000-4000-8000-000000000003';
export const PROF_B1 = '30000000-0000-4000-8000-000000000101';
export const TIPO_TITULO = '40000000-0000-4000-8000-000000000001';
export const TIPO_IDENTIDAD = '40000000-0000-4000-8000-000000000002';
export const TIPO_CERTIFICADO = '40000000-0000-4000-8000-000000000003';
export const DOC_TITULO_A1 = '50000000-0000-4000-8000-000000000001';
export const CRED_A1 = '60000000-0000-4000-8000-000000000001';
export const FORM_A1 = '70000000-0000-4000-8000-000000000001';

function texto(valor: string): string {
  return `'${valor.replaceAll("'", "''")}'`;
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
    nombre: string;
    apellido: string;
    matricula: string;
    estado: string;
  },
): Promise<void> {
  await q(
    driver,
    `insert into public.profesionales(
       id, tenant_id, user_id, nombre_completo, matricula, estado_habilitacion, datos,
       nombre, apellido, fecha_alta_matricula, foto_url, especialidades, lugar_atencion
     ) values ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9,'2020-01-15',null,$10::text[],$11)`,
    [
      e.id,
      e.tenantId,
      e.userId ?? null,
      `${e.nombre} ${e.apellido}`,
      e.matricula,
      e.estado,
      JSON.stringify({ cohorte: 'ficticia' }),
      e.nombre,
      e.apellido,
      ['Podología general'],
      'Consultorio Ejemplo 1',
    ],
  );
}

/** Datos ficticios completos: auth validado, legajos, tipos, documentos, formación y credencial. */
export async function prepararEscenarioProfesionales(driver: PgliteDriver): Promise<void> {
  await sincronizarPermisos(driver);
  for (const tenant of [
    { id: TENANT_DEMO_ID, slug: 'colegio-podologos-jujuy', nombre: 'Colegio Demo' },
    { id: TENANT_DEMO_B_ID, slug: 'colegio-demo-b', nombre: 'Colegio Demo B' },
  ]) {
    await q(
      driver,
      `insert into public.tenants(id,slug,nombre,tipo,zona_horaria,configuracion)
       values ($1,$2,$3,'colegio','America/Argentina/Jujuy','{}'::jsonb)`,
      [tenant.id, tenant.slug, tenant.nombre],
    );
  }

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
    nombre: 'Ana',
    apellido: 'Ejemplo',
    matricula: 'MP-0001',
    estado: 'habilitado',
  });
  await insertarProfesional(driver, {
    id: PROF_A2,
    tenantId: TENANT_DEMO_ID,
    nombre: 'Bruno',
    apellido: 'Ficticio',
    matricula: 'MP-0002',
    estado: 'pendiente',
  });
  await insertarProfesional(driver, {
    id: PROF_A3,
    tenantId: TENANT_DEMO_ID,
    nombre: 'Carla',
    apellido: 'Muestra',
    matricula: 'MP-0003',
    estado: 'no_habilitado',
  });
  await insertarProfesional(driver, {
    id: PROF_B1,
    tenantId: TENANT_DEMO_B_ID,
    nombre: 'Dario',
    apellido: 'Ejemplo',
    matricula: 'MP-0101',
    estado: 'habilitado',
  });

  await q(
    driver,
    `insert into public.profesionales_datos_personales(
       tenant_id, profesional_id, dni, fecha_nacimiento, telefono, email, domicilio
     ) values
       ($1,$2,'00.000.001','1990-01-02','+540000000000','ana.ejemplo@ejemplo.invalid','Calle Ejemplo 123'),
       ($1,$3,'00.000.002','1991-02-03','+540000000000','bruno.ejemplo@ejemplo.invalid','Calle Ejemplo 124')`,
    [TENANT_DEMO_ID, PROF_A1, PROF_A2],
  );

  for (const tipo of [
    [TIPO_TITULO, 'titulo', 'Título habilitante', true],
    [TIPO_IDENTIDAD, 'documento_identidad', 'Documento de identidad', true],
    [TIPO_CERTIFICADO, 'certificado_antecedentes', 'Certificado de antecedentes', false],
  ]) {
    await q(
      driver,
      'insert into public.tipos_documento(id,tenant_id,codigo,nombre,obligatorio) values($1,$2,$3,$4,$5)',
      [tipo[0], TENANT_DEMO_ID, tipo[1], tipo[2], tipo[3]],
    );
  }
  await q(
    driver,
    `insert into public.documentos(id,tenant_id,profesional_id,tipo_documento_id,estado,anio,presentado_en)
     values
       ($1,$2,$3,$4,'presentado',2025,now()),
       ('50000000-0000-4000-8000-000000000002',$2,$3,$5,'faltante',2025,null),
       ('50000000-0000-4000-8000-000000000003',$2,$6,$4,'presentado',2025,now()),
       ('50000000-0000-4000-8000-000000000004',$2,$6,$5,'presentado',2025,now())`,
    [DOC_TITULO_A1, TENANT_DEMO_ID, PROF_A1, TIPO_TITULO, TIPO_IDENTIDAD, PROF_A2],
  );
  await q(
    driver,
    `insert into public.formaciones(
       id,tenant_id,profesional_id,tipo,titulo,institucion,fecha,anio,horas,detalle,documento_id
     ) values ($1,$2,$3,'titulo','Podólogo Universitario','Universidad Ejemplo',null,2015,null,null,$4)`,
    [FORM_A1, TENANT_DEMO_ID, PROF_A1, DOC_TITULO_A1],
  );
  await q(
    driver,
    `insert into public.credenciales(id,tenant_id,profesional_id,token_verificacion)
     values ($1,$2,$3,$4)`,
    [CRED_A1, TENANT_DEMO_ID, PROF_A1, 'a'.repeat(43)],
  );
}

export async function crearAppProfesionales(): Promise<{
  app: INestApplication;
  driver: PgliteDriver;
  cerrar: () => Promise<void>;
}> {
  const base = await crearBaseDePrueba();
  await prepararEscenarioProfesionales(base.driver);
  const prueba = await crearAppDePrueba({
    driver: base.driver,
    env: { THROTTLE_GLOBAL_POR_MINUTO: '100000', THROTTLE_AUTH_POR_MINUTO: '100000' },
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

export function auth(token: string) {
  return { Authorization: `Bearer ${token}` };
}

export { texto };
