/**
 * Escenario ficticio del portal público (WI-P). Todos los datos son inventados:
 * DNI 00.000.0xx, «Instituto Ejemplo», correos en ejemplo.invalid.
 * Se inserta como administrador porque las tablas tienen RLS FORCE.
 * ADR 0020: los datos de negocio viven en el schema tenant_<slug_seguro>_<uuid12> de cada
 * institución (lo provisiona insertarTenantFicticio); usuarios, pertenencias y
 * membresías quedan en el control plane public.*.
 */
import { PgliteDriver } from '../../../src/database/drivers/pglite.driver';
import { nombreSchemaTenant } from '../../../src/database/provisionamiento/schema-nombre';
import { sincronizarPermisos } from '../../../src/modules/permisos/sincronizar-permisos';
import { insertarTenantFicticio } from '../../helpers';
import {
  TENANT_DEMO_B_ID,
  TENANT_DEMO_B_SLUG,
  TENANT_DEMO_ID,
  TENANT_DEMO_SLUG,
  USUARIOS_DEV,
  type ClaveUsuarioDev,
} from '../../../src/modules/auth/drivers/usuarios-dev';

export const SLUG = 'colegio-podologos-jujuy';
export const SLUG_B = 'colegio-demo-b';

/** Schemas tenant provisionados (ADR 0020): tenant_<slug_seguro>_<uuid12> determinístico. */
export const SCHEMA_DEMO = nombreSchemaTenant(TENANT_DEMO_ID, TENANT_DEMO_SLUG);
export const SCHEMA_DEMO_B = nombreSchemaTenant(TENANT_DEMO_B_ID, TENANT_DEMO_B_SLUG);

function schemaDeTenant(tenantId: string): string {
  if (tenantId === TENANT_DEMO_ID) return SCHEMA_DEMO;
  if (tenantId === TENANT_DEMO_B_ID) return SCHEMA_DEMO_B;
  throw new Error('Tenant desconocido en el fixture: no se puede derivar el schema sin slug');
}

/** Habilitados del tenant demo. */
export const PROF_ANA = '31000000-0000-4000-8000-000000000001';
export const PROF_BRUNO = '31000000-0000-4000-8000-000000000002';
/** No habilitado del tenant demo. */
export const PROF_CARLA = '31000000-0000-4000-8000-000000000003';
/** Habilitado del tenant B (aislamiento). */
export const PROF_B1 = '31000000-0000-4000-8000-000000000101';

const TIPO_TITULO = '41000000-0000-4000-8000-000000000001';
const DOC_RESPALDO_ANA = '51000000-0000-4000-8000-000000000001';

async function q(driver: PgliteDriver, sql: string, params: unknown[] = []): Promise<void> {
  await driver.consultarComoAdministrador(sql, params);
}

async function insertarProfesional(
  driver: PgliteDriver,
  e: {
    id: string;
    tenantId: string;
    nombre: string;
    apellido: string;
    matricula: string;
    estado: string;
    localidad?: string | null;
  },
): Promise<void> {
  // El nombre del schema es determinístico y validado (tenant_<slug_seguro>_<uuid12>):
  // se interpola solo como identificador; los valores van parametrizados.
  const schema = schemaDeTenant(e.tenantId);
  await q(
    driver,
    `insert into "${schema}".profesionales(
       id, tenant_id, user_id, nombre_completo, matricula, estado_habilitacion, datos,
       nombre, apellido, fecha_alta_matricula, foto_url, especialidades, lugar_atencion, localidad
     ) values ($1,$2,null,$3,$4,$5,'{"cohorte":"ficticia"}'::jsonb,$6,$7,'2020-01-15',null,$8::text[],$9,$10)`,
    [
      e.id,
      e.tenantId,
      `${e.nombre} ${e.apellido}`,
      e.matricula,
      e.estado,
      e.nombre,
      e.apellido,
      ['Podología general'],
      'Consultorio Ejemplo 1',
      e.localidad ?? null,
    ],
  );
  // Datos personales ficticios: jamás deben aparecer en ninguna respuesta pública.
  await q(
    driver,
    `insert into "${schema}".profesionales_datos_personales(
       tenant_id, profesional_id, dni, fecha_nacimiento, telefono, email, domicilio
     ) values ($1,$2,$3,'1990-01-01','+540000000000',$4,'Calle Ejemplo 1')`,
    [e.tenantId, e.id, `00.000.0${e.matricula.slice(-2)}`, `${e.id}@ejemplo.invalid`],
  );
}

/** Usuarios dev validados con membresía, para probar que con token la respuesta es la misma. */
async function insertarMembresias(driver: PgliteDriver): Promise<void> {
  const delDemo: ClaveUsuarioDev[] = [
    'presidencia',
    'secretaria',
    'tesoreria',
    'administrador-institucion',
    'profesional',
    'paciente',
  ];
  const roles: Record<string, string> = {
    presidencia: 'presidencia',
    secretaria: 'secretaria',
    tesoreria: 'tesoreria',
    'administrador-institucion': 'administrador_institucion',
    profesional: 'profesional',
    paciente: 'paciente',
  };
  for (const clave of delDemo) {
    const userId = USUARIOS_DEV[clave];
    await q(
      driver,
      `insert into public.usuarios(id, auth_proveedor, nombre_visible, estado)
       values ($1,'dev','Usuario Ejemplo','activo') on conflict (id) do nothing`,
      [userId],
    );
    await q(
      driver,
      `insert into public.usuario_institucion(tenant_id, user_id, estado_validacion)
       values ($1,$2,'validado') on conflict (tenant_id, user_id) do nothing`,
      [TENANT_DEMO_ID, userId],
    );
    await q(
      driver,
      'insert into public.membresias(tenant_id,user_id,rol) values($1,$2,$3) on conflict do nothing',
      [TENANT_DEMO_ID, userId, roles[clave]],
    );
  }
}

export async function prepararEscenarioPortalPublico(driver: PgliteDriver): Promise<void> {
  await sincronizarPermisos(driver);
  // Alta + provisión del schema tenant (ADR 0020): crea tenant_<slug_seguro>_<uuid12>,
  // aplica las migraciones tenant y marca estado_provisionamiento 'activo'.
  for (const tenant of [
    { id: TENANT_DEMO_ID, slug: SLUG, nombre: 'Colegio Demo' },
    { id: TENANT_DEMO_B_ID, slug: SLUG_B, nombre: 'Colegio Demo B' },
  ]) {
    await insertarTenantFicticio(driver, tenant);
  }
  await insertarMembresias(driver);

  await insertarProfesional(driver, {
    id: PROF_ANA,
    tenantId: TENANT_DEMO_ID,
    nombre: 'Ana',
    apellido: 'Ejemplo',
    matricula: 'MP-0001',
    estado: 'habilitado',
    localidad: 'San Salvador de Jujuy',
  });
  await insertarProfesional(driver, {
    id: PROF_BRUNO,
    tenantId: TENANT_DEMO_ID,
    nombre: 'Bruno',
    apellido: 'Ejemplo',
    matricula: 'MP-0002',
    estado: 'habilitado',
  });
  await insertarProfesional(driver, {
    id: PROF_CARLA,
    tenantId: TENANT_DEMO_ID,
    nombre: 'Carla',
    apellido: 'Ejemplo',
    matricula: 'MP-0003',
    estado: 'no_habilitado',
  });
  await insertarProfesional(driver, {
    id: PROF_B1,
    tenantId: TENANT_DEMO_B_ID,
    nombre: 'Ana',
    apellido: 'Ejemplo',
    matricula: 'MP-0009',
    estado: 'habilitado',
  });

  // Formación pública de Ana: diploma validado con respaldo aprobado y curso validado; otro curso queda pendiente y no se expone.
  await q(
    driver,
    `insert into "${SCHEMA_DEMO}".tipos_documento(id,tenant_id,codigo,nombre,obligatorio) values($1,$2,$3,$4,false)`,
    [TIPO_TITULO, TENANT_DEMO_ID, 'titulo', 'Título habilitante'],
  );
  await q(
    driver,
    `insert into "${SCHEMA_DEMO}".documentos(id,tenant_id,profesional_id,tipo_documento_id,estado,presentado_en)
     values ($1,$2,$3,$4,'aprobado',now())`,
    [DOC_RESPALDO_ANA, TENANT_DEMO_ID, PROF_ANA, TIPO_TITULO],
  );
  await q(
    driver,
    `insert into "${SCHEMA_DEMO}".formaciones(
       tenant_id,profesional_id,tipo,titulo,institucion,fecha,anio,horas,detalle,documento_id,estado_validacion,validada_en
     ) values
       ($1,$2,'diploma','Diploma de ejemplo','Instituto Ejemplo','2015-12-01',2015,null,null,$3,'validada','2026-01-10T12:00:00Z'),
       ($1,$2,'diploma','Diploma sin fecha de ejemplo','Instituto Ejemplo',null,2024,null,null,null,'validada','2026-01-11T12:00:00Z'),
       ($1,$2,'curso','Curso de ejemplo','Instituto Ejemplo','2022-06-01',2022,40,null,null,'validada','2026-01-11T12:00:00Z'),
       ($1,$2,'curso','Curso pendiente de ejemplo','Instituto Ejemplo','2023-06-01',2023,40,null,null,'pendiente',null)`,
    [TENANT_DEMO_ID, PROF_ANA, DOC_RESPALDO_ANA],
  );
}

/**
 * Recorre recursivamente un JSON y devuelve las claves prohibidas encontradas.
 * Excepción: la envoltura `datos` de Pagina<T> en la raíz no es el campo `datos`
 * libre del legajo, así que se recorre su contenido sin marcarla.
 */
export function clavesProhibidas(valor: unknown, ruta = '', esRaiz = true): string[] {
  const PROHIBIDAS = new Set([
    'dni',
    'fechaNacimiento',
    'telefono',
    'email',
    'domicilio',
    'lugarAtencion',
    'especialidades',
    'datos',
    'userId',
  ]);
  const encontradas: string[] = [];
  if (Array.isArray(valor)) {
    valor.forEach((item, i) => encontradas.push(...clavesProhibidas(item, `${ruta}[${i}]`, false)));
  } else if (valor !== null && typeof valor === 'object') {
    for (const [clave, sub] of Object.entries(valor)) {
      const esEnvolturaPagina = esRaiz && clave === 'datos' && Array.isArray(sub);
      if (PROHIBIDAS.has(clave) && !esEnvolturaPagina) encontradas.push(`${ruta}.${clave}`);
      encontradas.push(...clavesProhibidas(sub, `${ruta}.${clave}`, false));
    }
  }
  return encontradas;
}
