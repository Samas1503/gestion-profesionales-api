import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PgliteDriver } from '../../../src/database/drivers/pglite.driver';
import { DevAuthDriver } from '../../../src/modules/auth/drivers/dev-auth.driver';
import { SECRETO_TEST, tokenDev } from '../../helpers';
import { crearAppProfesionales, PROF_A1, PROF_A3, SCHEMA_A, texto } from './helpers-profesionales';
import { TENANT_DEMO_ID } from '../../../src/modules/auth/drivers/usuarios-dev';

let app: INestApplication;
let driver: PgliteDriver;
let cerrar: () => Promise<void>;

type Clave = Parameters<typeof tokenDev>[0];
function como(clave: Clave) {
  return { Authorization: `Bearer ${tokenDev(clave)}` };
}

const ACTUALIZACION = {
  fechaNacimiento: '1992-03-04',
  email: 'ana.actualizada@ejemplo.invalid',
  telefono: '+540000000099',
  domicilio: 'Avenida Ficticia 456',
};

type DatosPersonalesFila = {
  dni: string | null;
  fecha_nacimiento: Date | string | null;
  telefono: string | null;
  email: string | null;
  domicilio: string | null;
};

async function datosPersonalesDe(profesionalId: string): Promise<DatosPersonalesFila | null> {
  const filas = await driver.consultarComoAdministrador<DatosPersonalesFila>(
    `select dni, to_char(fecha_nacimiento, 'YYYY-MM-DD') as fecha_nacimiento, telefono, email, domicilio
     from ${SCHEMA_A}.profesionales_datos_personales
     where tenant_id = $1 and profesional_id = $2`,
    [TENANT_DEMO_ID, profesionalId],
  );
  return filas[0] ?? null;
}

beforeAll(async () => {
  const prueba = await crearAppProfesionales();
  app = prueba.app;
  driver = prueba.driver;
  cerrar = prueba.cerrar;
}, 120000);

afterAll(async () => {
  await cerrar();
});

describe('PATCH /v1/profesionales/yo', () => {
  it('el profesional actualiza fechaNacimiento, email, telefono y domicilio de su propio legajo', async () => {
    const res = await request(app.getHttpServer())
      .patch('/v1/profesionales/yo')
      .set(como('profesional'))
      .send(ACTUALIZACION)
      .expect(200);

    expect(res.headers['cache-control']).toContain('no-store');
    expect(Object.keys(res.body).sort()).toEqual(
      [
        'id',
        'nombreCompleto',
        'matricula',
        'estadoHabilitacion',
        'nombre',
        'apellido',
        'fechaAltaMatricula',
        'fotoUrl',
        'localidad',
        'lugarAtencion',
        'documentacionFaltante',
        'formacion',
        'datosPersonales',
      ].sort(),
    );
    expect(res.body).not.toHaveProperty('datos');
    expect(res.body).not.toHaveProperty('userId');
    expect(res.body.id).toBe(PROF_A1);
    expect(res.body.datosPersonales).toEqual({
      dni: '00.000.001',
      ...ACTUALIZACION,
    });

    const persistido = await datosPersonalesDe(PROF_A1);
    expect(persistido).toMatchObject({
      dni: '00.000.001',
      email: ACTUALIZACION.email,
      telefono: ACTUALIZACION.telefono,
      domicilio: ACTUALIZACION.domicilio,
    });
    expect(String(persistido?.fecha_nacimiento).slice(0, 10)).toBe(ACTUALIZACION.fechaNacimiento);
  });

  it('null borra un valor anulable y omitir una clave conserva el valor actual', async () => {
    const res = await request(app.getHttpServer())
      .patch('/v1/profesionales/yo')
      .set(como('profesional'))
      .send({ telefono: null })
      .expect(200);
    expect(res.body.datosPersonales.telefono).toBeNull();
    expect(res.body.datosPersonales.email).toBe(ACTUALIZACION.email);
    expect(res.body.datosPersonales.domicilio).toBe(ACTUALIZACION.domicilio);
  });

  it.each([
    ['dni', '00.000.999'],
    ['matricula', 'MP-9999'],
    ['estado', 'no_habilitado'],
    ['estadoHabilitacion', 'no_habilitado'],
    ['nombre', 'Nombre Cambiado'],
    ['apellido', 'Apellido Cambiado'],
    ['datosProfesionales', {}],
    ['datosPersonales', { email: 'anidado@ejemplo.invalid' }],
    ['profesionalId', '30000000-0000-4000-8000-000000000002'],
    ['campoInventado', 'valor'],
  ] as const)('rechaza el campo no editable %s sin modificar nada', async (campo, valor) => {
    const antes = await datosPersonalesDe(PROF_A1);
    await request(app.getHttpServer())
      .patch('/v1/profesionales/yo')
      .set(como('profesional'))
      .send({ telefono: '+540000000777', [campo]: valor })
      .expect(400);
    expect(await datosPersonalesDe(PROF_A1)).toEqual(antes);
  });

  it('un body vacío responde 400', async () => {
    await request(app.getHttpServer())
      .patch('/v1/profesionales/yo')
      .set(como('profesional'))
      .send({})
      .expect(400);
  });

  it.each([
    ['null', 'null'],
    ['array', '[]'],
    ['string', '"texto"'],
  ])('un body de tipo %s responde 400', async (_tipo, cuerpo) => {
    await request(app.getHttpServer())
      .patch('/v1/profesionales/yo')
      .set(como('profesional'))
      .set('Content-Type', 'application/json')
      .send(cuerpo)
      .expect(400);
  });

  it.each([
    { body: { email: 'correo-invalido' }, nombre: 'email inválido' },
    { body: { fechaNacimiento: '04/03/1992' }, nombre: 'fecha con formato distinto' },
    { body: { telefono: '1'.repeat(31) }, nombre: 'teléfono demasiado largo' },
    { body: { domicilio: 'x'.repeat(301) }, nombre: 'domicilio demasiado largo' },
  ])('la validación compartida rechaza $nombre', async ({ body }) => {
    const antes = await datosPersonalesDe(PROF_A1);
    await request(app.getHttpServer())
      .patch('/v1/profesionales/yo')
      .set(como('profesional'))
      .send(body)
      .expect(400);
    expect(await datosPersonalesDe(PROF_A1)).toEqual(antes);
  });

  it('profesional sin legajo vinculado recibe 403 PROFESIONAL_NO_VINCULADO', async () => {
    const res = await request(app.getHttpServer())
      .patch('/v1/profesionales/yo')
      .set(como('profesional-sin-legajo'))
      .send({ telefono: '+540000000100' })
      .expect(403);
    expect(res.body.codigo).toBe('PROFESIONAL_NO_VINCULADO');
  });

  it('sin sesión recibe 401', async () => {
    await request(app.getHttpServer())
      .patch('/v1/profesionales/yo')
      .send({ telefono: '+540000000100' })
      .expect(401);
  });

  it.each([
    'presidencia',
    'secretaria',
    'tesoreria',
    'administrador-institucion',
    'paciente',
  ] as const)(
    '%s no puede usar la ruta propia aunque tenga edición interna por otra vía',
    async (rol) => {
      const res = await request(app.getHttpServer())
        .patch('/v1/profesionales/yo')
        .set(como(rol))
        .send({ telefono: '+540000000100' })
        .expect(403);
      expect(res.body.codigo).toBe('SIN_PERMISO');
    },
  );

  it('registra auditoría de dominio con campos y sin valores personales', async () => {
    const filas = await driver.consultarComoAdministrador<{
      accion: string;
      recurso_tipo: string;
      detalle: Record<string, unknown>;
      diff: Record<string, unknown> | null;
      actor_roles: string[];
    }>(
      `select accion, recurso_tipo, detalle, diff, actor_roles
       from ${SCHEMA_A}.auditoria
       where origen = 'dominio'
         and accion = 'datos_personales.actualizar_propio'
         and recurso_id = $1
       order by ocurrido_en`,
      [PROF_A1],
    );
    const fila = filas.find(
      (x) => Array.isArray(x.detalle.campos) && x.detalle.campos.length === 4,
    );
    expect(fila).toBeTruthy();
    expect(fila?.recurso_tipo).toBe('datos_personales');
    expect(fila?.actor_roles).toContain('profesional');
    expect(fila?.detalle.campos).toEqual(
      expect.arrayContaining(['fechaNacimiento', 'email', 'telefono', 'domicilio']),
    );
    expect(fila?.diff).toBeNull();
    const serializado = JSON.stringify(fila);
    expect(serializado).not.toContain(ACTUALIZACION.email);
    expect(serializado).not.toContain(ACTUALIZACION.telefono);
    expect(serializado).not.toContain(ACTUALIZACION.domicilio);
    expect(serializado).not.toContain(ACTUALIZACION.fechaNacimiento);
  });

  it('crea la fila de datos personales cuando el legajo vinculado todavía no la tiene', async () => {
    const userId = '20000000-0000-4000-8000-000000000099';
    await driver.consultarComoAdministrador(
      `insert into public.usuarios(id, auth_proveedor, email, nombre_visible, estado)
       values ($1, 'dev', $2, 'Usuario Ficticio Sin Datos', 'activo')
       on conflict (id) do nothing`,
      [userId, `${userId}@ejemplo.invalid`],
    );
    await driver.consultarComoAdministrador(
      `insert into public.usuario_institucion(tenant_id, user_id, estado_validacion)
       values ($1, $2, 'validado')
       on conflict (tenant_id, user_id) do nothing`,
      [TENANT_DEMO_ID, userId],
    );
    await driver.consultarComoAdministrador(
      'insert into public.membresias(tenant_id, user_id, rol) values ($1, $2, $3)',
      [TENANT_DEMO_ID, userId, 'profesional'],
    );
    await driver.consultarComoAdministrador(
      `update ${SCHEMA_A}.profesionales
       set user_id = $1
       where tenant_id = $2 and id = $3`,
      [userId, TENANT_DEMO_ID, PROF_A3],
    );

    const token = new DevAuthDriver(SECRETO_TEST, 'test').firmar(userId);
    const res = await request(app.getHttpServer())
      .patch('/v1/profesionales/yo')
      .set('Authorization', `Bearer ${token}`)
      .send({ domicilio: 'Calle Ficticia 789', telefono: '+540000000101' })
      .expect(200);

    expect(res.body.id).toBe(PROF_A3);
    expect(res.body.datosPersonales).toEqual({
      dni: null,
      fechaNacimiento: null,
      email: null,
      telefono: '+540000000101',
      domicilio: 'Calle Ficticia 789',
    });
    expect(await datosPersonalesDe(PROF_A3)).toMatchObject({
      dni: null,
      email: null,
      telefono: '+540000000101',
      domicilio: 'Calle Ficticia 789',
    });
  });

  it('la ruta yo no se interpreta como profesionalId en PATCH', async () => {
    const res = await request(app.getHttpServer())
      .patch('/v1/profesionales/yo')
      .set(como('profesional'))
      .send({ domicilio: texto('Domicilio Ficticio Final') })
      .expect(200);
    expect(res.body.id).toBe(PROF_A1);
  });
});
