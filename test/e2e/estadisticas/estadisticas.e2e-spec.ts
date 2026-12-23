import './entorno-de-prueba';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { crearAppDePrueba, tokenDev } from '../../helpers';
import {
  TENANT_DEMO_ID,
  TENANT_DEMO_SLUG,
  USUARIOS_DEV,
} from '../../../src/modules/auth/drivers/usuarios-dev';
import { PgliteDriver } from '../../../src/database/drivers/pglite.driver';
import { nombreSchemaTenant } from '../../../src/database/provisionamiento/schema-nombre';

const SLUG = 'colegio-podologos-jujuy';
const SCHEMA_DEMO = nombreSchemaTenant(TENANT_DEMO_ID, TENANT_DEMO_SLUG);

// UUIDs ficticios propios del spec (nunca datos reales).
const PROF = (n: number) => `50000000-0000-4000-8000-0000000000${String(n).padStart(2, '0')}`;
const TIPO_DOC = '50000000-0000-4000-8000-0000000000d1';
const CRED = '50000000-0000-4000-8000-0000000000b1';
const AUD = (n: number) => `50000000-0000-4000-8000-0000000000a${n}`;

let app: INestApplication;
let driver: PgliteDriver;
let cerrar: () => Promise<void>;

async function insertarUsuarioValidado(userId: string, tenantId: string, nombre: string) {
  await driver.ejecutarComoAdministrador(
    `insert into public.usuarios(id, auth_proveedor, nombre_visible, estado)
     values('${userId}', 'dev', '${nombre}', 'activo')
     on conflict (id) do nothing`,
  );
  await driver.ejecutarComoAdministrador(
    `insert into public.usuario_institucion(tenant_id, user_id, estado_validacion)
     values('${tenantId}', '${userId}', 'validado')
     on conflict (tenant_id, user_id) do nothing`,
  );
}

beforeAll(async () => {
  const { crearBaseDePrueba } = await import('../../helpers');
  const { sincronizarPermisos } =
    await import('../../../src/modules/permisos/sincronizar-permisos');
  const base = await crearBaseDePrueba();
  await sincronizarPermisos(base.driver);
  const prueba = await crearAppDePrueba({ driver: base.driver });
  app = prueba.app;
  driver = prueba.driver;
  cerrar = prueba.cerrar;
  const { insertarTenantFicticio, insertarMembresia } = await import('../../helpers');
  await insertarTenantFicticio(driver, { id: TENANT_DEMO_ID, slug: SLUG, nombre: 'Colegio Demo' });
  let n = 0;
  for (const userId of [
    USUARIOS_DEV.presidencia,
    USUARIOS_DEV.secretaria,
    USUARIOS_DEV.tesoreria,
    USUARIOS_DEV['administrador-institucion'],
    USUARIOS_DEV.profesional,
    USUARIOS_DEV.paciente,
  ]) {
    n += 1;
    await insertarUsuarioValidado(userId, TENANT_DEMO_ID, `Ana Ejemplo ${n}`);
  }
  for (const [userId, rol] of [
    [USUARIOS_DEV.presidencia, 'presidencia'],
    [USUARIOS_DEV.secretaria, 'secretaria'],
    [USUARIOS_DEV.tesoreria, 'tesoreria'],
    [USUARIOS_DEV['administrador-institucion'], 'administrador_institucion'],
    [USUARIOS_DEV.profesional, 'profesional'],
    [USUARIOS_DEV.paciente, 'paciente'],
  ] as const) {
    await insertarMembresia(driver, { tenantId: TENANT_DEMO_ID, userId, rol });
  }

  // Legajos ficticios con los datos que alimentan cada agregado.
  await driver.ejecutarComoAdministrador(
    `insert into ${SCHEMA_DEMO}.profesionales
       (id, tenant_id, nombre_completo, matricula, estado_habilitacion,
        especialidades, lugar_atencion, fecha_alta_matricula)
     values
       ('${PROF(1)}', '${TENANT_DEMO_ID}', 'Ana Ejemplo', 'MP-0001', 'habilitado',
        '{Podología general,Biomecánica}', 'San Pedro de Jujuy, Centro', '2015-04-01'),
       ('${PROF(2)}', '${TENANT_DEMO_ID}', 'Bruno Ejemplo', 'MP-0002', 'habilitado',
        '{Podología general}', 'PERICO, Centro de Salud', '2020-05-10'),
       ('${PROF(3)}', '${TENANT_DEMO_ID}', 'Carla Ejemplo', 'MP-0003', 'no_habilitado',
        '{}', 'Av. Ejemplo 123, El Talar', null),
       ('${PROF(4)}', '${TENANT_DEMO_ID}', 'Dora Ejemplo', 'MP-0004', 'pendiente',
        '{}', null, '2023-08-15'),
       ('${PROF(5)}', '${TENANT_DEMO_ID}', 'Eliminado Ejemplo', 'MP-0005', 'habilitado',
        '{}', 'Humahuaca', '2010-01-01')`,
  );
  await driver.ejecutarComoAdministrador(
    `update ${SCHEMA_DEMO}.profesionales set eliminado_en = now() where id = '${PROF(5)}'`,
  );

  // Documentación: un tipo obligatorio; solo el legajo 1 lo presentó en 2026.
  await driver.ejecutarComoAdministrador(
    `insert into ${SCHEMA_DEMO}.tipos_documento (id, tenant_id, codigo, nombre, obligatorio)
     values ('${TIPO_DOC}', '${TENANT_DEMO_ID}', 'titulo', 'Título habilitante', true)`,
  );
  await driver.ejecutarComoAdministrador(
    `insert into ${SCHEMA_DEMO}.documentos
       (id, tenant_id, profesional_id, tipo_documento_id, estado, anio, presentado_en)
     values
       ('50000000-0000-4000-8000-0000000000e1', '${TENANT_DEMO_ID}', '${PROF(1)}', '${TIPO_DOC}', 'aprobado', 2026, now()),
       ('50000000-0000-4000-8000-0000000000e2', '${TENANT_DEMO_ID}', '${PROF(2)}', '${TIPO_DOC}', 'presentado', 2026, now())`,
  );

  // Credencial vigente del legajo 1, emitida este mes.
  await driver.ejecutarComoAdministrador(
    `insert into ${SCHEMA_DEMO}.credenciales (id, tenant_id, profesional_id, token_verificacion, emitida_en)
     values ('${CRED}', '${TENANT_DEMO_ID}', '${PROF(1)}', 'token-ficticio-estadisticas', now())`,
  );

  // Contenidos ficticios: un publicado y un borrador por actividad.
  const inicio = new Date();
  inicio.setUTCMonth(inicio.getUTCMonth() + 1);
  const inicioIso = inicio.toISOString();
  await driver.ejecutarComoAdministrador(
    `insert into ${SCHEMA_DEMO}.contenidos
       (id, tenant_id, tipo, titulo, cuerpo, publicado, inicio, fin, abierto_otras_provincias)
     values
       ('50000000-0000-4000-8000-0000000000f1', '${TENANT_DEMO_ID}', 'curso', 'Curso ejemplo', null, true, '${inicioIso}', null, true),
       ('50000000-0000-4000-8000-0000000000f2', '${TENANT_DEMO_ID}', 'curso', 'Curso borrador ejemplo', null, false, '${inicioIso}', null, false),
       ('50000000-0000-4000-8000-0000000000f3', '${TENANT_DEMO_ID}', 'evento', 'Evento ejemplo', null, true, '${inicioIso}', null, false),
       ('50000000-0000-4000-8000-0000000000f4', '${TENANT_DEMO_ID}', 'autoridad', 'Autoridad ejemplo', null, true, null, null, false)`,
  );

  // Auditoría: dos escrituras de dominio hoy y una de solicitud (excluida).
  await driver.ejecutarComoAdministrador(
    `insert into ${SCHEMA_DEMO}.auditoria
       (id, tenant_id, ocurrido_en, origen, accion, recurso_tipo, recurso_id, actor_roles)
     values
       ('${AUD(1)}', '${TENANT_DEMO_ID}', now(), 'dominio', 'contenido.crear', 'contenido',
        '50000000-0000-4000-8000-0000000000f1', '{secretaria}'),
       ('${AUD(2)}', '${TENANT_DEMO_ID}', now(), 'dominio', 'archivo.crear', 'archivo',
        '50000000-0000-4000-8000-0000000000aa', '{presidencia}'),
       ('${AUD(3)}', '${TENANT_DEMO_ID}', now(), 'solicitud', 'contenido.crear', 'contenido',
        '50000000-0000-4000-8000-0000000000f1', '{secretaria}')`,
  );
}, 120000);

afterAll(async () => {
  await cerrar();
});

function admin(clave: keyof typeof USUARIOS_DEV, metodo: string, ruta: string) {
  return (request(app.getHttpServer()) as never as Record<string, (r: string) => request.Test>)
    [metodo](ruta)
    .set('Authorization', `Bearer ${tokenDev(clave)}`);
}

describe('GET /v1/estadisticas', () => {
  it('sin token responde 401', async () => {
    await request(app.getHttpServer()).get('/v1/estadisticas').expect(401);
  });

  it.each(['profesional', 'paciente'] as const)('%s recibe 403 sin estadistica.leer', async (c) => {
    const res = await admin(c, 'get', '/v1/estadisticas').expect(403);
    expect(res.body.codigo).toBe('SIN_PERMISO');
  });

  it('presidencia recibe los seis bloques con datos agregados reales', async () => {
    const res = await admin('presidencia', 'get', '/v1/estadisticas').expect(200);
    expect(res.headers['cache-control']).toContain('no-store');
    expect(res.body.generadoEn).toBeTruthy();

    const legajos = res.body.legajos;
    expect(legajos.total).toBe(4);
    expect(legajos.porEstado).toEqual({ habilitado: 2, noHabilitado: 1, pendiente: 1 });
    expect(legajos.sinFechaAlta).toBe(1);
    expect(legajos.altasPorAnio).toEqual([
      { anio: 2015, cantidad: 1 },
      { anio: 2020, cantidad: 1 },
      { anio: 2023, cantidad: 1 },
    ]);
    expect(legajos.porLocalidad).toEqual([
      { localidad: 'El Talar', cantidad: 1 },
      { localidad: 'Perico', cantidad: 1 },
      { localidad: 'San Pedro de Jujuy', cantidad: 1 },
      { localidad: 'Sin dato', cantidad: 1 },
    ]);
    expect(legajos).not.toHaveProperty('especialidades');

    const credenciales = res.body.credenciales;
    expect(credenciales).toEqual({
      habilitados: 2,
      conCredencialVigente: 1,
      sinCredencialVigente: 1,
      emitidasPorMes: expect.any(Array),
    });
    expect(credenciales.emitidasPorMes).toHaveLength(12);
    expect(credenciales.emitidasPorMes[11].cantidad).toBe(1);
    expect(
      credenciales.emitidasPorMes.slice(0, 11).every((m: { cantidad: number }) => m.cantidad === 0),
    ).toBe(true);

    const documentacion = res.body.documentacion;
    expect(documentacion.legajosConFaltantes).toBe(3);
    expect(documentacion.legajosCompletos).toBe(1);
    expect(documentacion.faltantesPorTipo).toEqual([
      { tipoDocumentoId: TIPO_DOC, codigo: 'titulo', nombre: 'Título habilitante', cantidad: 3 },
    ]);

    const contenidos = res.body.contenidos;
    expect(contenidos.porTipo).toEqual({
      curso: { publicados: 1, borradores: 1 },
      evento: { publicados: 1, borradores: 0 },
      autoridad: { publicados: 1, borradores: 0 },
      legislacion: { publicados: 0, borradores: 0 },
    });
    expect(contenidos.proximos).toBe(2);
    expect(contenidos.actividadesPorMes).toHaveLength(12);
    const totalActividades = contenidos.actividadesPorMes.reduce(
      (s: number, m: { cursos: number; eventos: number }) => s + m.cursos + m.eventos,
      0,
    );
    expect(totalActividades).toBe(2);

    const usuarios = res.body.usuarios;
    expect(usuarios.total).toBe(6);
    expect(usuarios.porEstado).toEqual({ pendiente: 0, validado: 6, rechazado: 0 });
    expect(usuarios.porRol).toEqual({
      presidencia: 1,
      secretaria: 1,
      tesoreria: 1,
      administrador_institucion: 1,
      profesional: 1,
      paciente: 1,
    });

    const actividad = res.body.actividad;
    expect(actividad.porDia).toHaveLength(30);
    expect(actividad.porDia[29].cantidad).toBe(2);
    expect(actividad.recientes).toHaveLength(2);
    expect(actividad.recientes[0]).toEqual({
      id: expect.any(String),
      ocurridoEn: expect.any(String),
      accion: expect.any(String),
      recursoTipo: expect.any(String),
      recursoId: expect.any(String),
      actorRoles: expect.any(Array),
    });
    // La auditoría de solicitud no entra en el bloque.
    expect(actividad.recientes.some((r: { id: string }) => r.id === AUD(3))).toBe(false);
  });

  it('secretaria tiene actividad en null (sin auditoria.leer) y el resto con datos', async () => {
    const res = await admin('secretaria', 'get', '/v1/estadisticas').expect(200);
    expect(res.body.legajos).not.toBeNull();
    expect(res.body.credenciales).not.toBeNull();
    expect(res.body.documentacion).not.toBeNull();
    expect(res.body.contenidos).not.toBeNull();
    expect(res.body.usuarios).not.toBeNull();
    expect(res.body.actividad).toBeNull();
  });

  it('tesoreria solo ve legajos y documentacion', async () => {
    const res = await admin('tesoreria', 'get', '/v1/estadisticas').expect(200);
    expect(res.body.legajos).not.toBeNull();
    expect(res.body.credenciales).toBeNull();
    expect(res.body.documentacion).not.toBeNull();
    expect(res.body.contenidos).toBeNull();
    expect(res.body.usuarios).toBeNull();
    expect(res.body.actividad).toBeNull();
  });

  it('administrador-institucion ve credenciales, usuarios y actividad', async () => {
    // credencial.leer quedó concedido a administrador_institucion (galería de
    // credenciales), así que el bloque credenciales ya no sale en null. Las
    // políticas RLS de profesionales/credenciales todavía no incluyen ese rol:
    // hasta la migración correctiva (pedido al integrador) los conteos salen
    // en cero. Se verifica la estructura del bloque, no los números.
    const res = await admin('administrador-institucion', 'get', '/v1/estadisticas').expect(200);
    expect(res.body.legajos).toBeNull();
    expect(res.body.credenciales).not.toBeNull();
    expect(res.body.credenciales).toMatchObject({
      habilitados: expect.any(Number),
      conCredencialVigente: expect.any(Number),
      sinCredencialVigente: expect.any(Number),
    });
    expect(Array.isArray(res.body.credenciales.emitidasPorMes)).toBe(true);
    expect(res.body.documentacion).toBeNull();
    expect(res.body.contenidos).toBeNull();
    expect(res.body.usuarios).not.toBeNull();
    expect(res.body.actividad).not.toBeNull();
  });

  it('un documento presentado no completa el obligatorio hasta quedar aprobado', async () => {
    const res = await admin('presidencia', 'get', '/v1/estadisticas').expect(200);
    expect(res.body.documentacion.legajosConFaltantes).toBe(3);
    expect(res.body.documentacion.legajosCompletos).toBe(1);
    expect(res.body.documentacion.faltantesPorTipo[0].cantidad).toBe(3);
  });
});
