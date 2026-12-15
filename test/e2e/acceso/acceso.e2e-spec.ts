import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { crearBaseDePrueba } from '../../helpers/base-de-prueba';
import { crearAppDePrueba, insertarTenantFicticio } from '../../helpers';
import { sincronizarPermisos } from '../../../src/modules/permisos/sincronizar-permisos';
import {
  generarContrasenaInicial,
  hashContrasena,
} from '../../../src/modules/auth/services/contrasenas';
import { PgliteDriver } from '../../../src/database/drivers/pglite.driver';

/**
 * e2e del ingreso con identificador y contraseña propia. Datos ficticios.
 * El tenant y la membresía son necesarios porque el guard resuelve la sesión
 * desde el control plane después del login.
 */
const TENANT_ID = '10000000-0000-4000-8000-0000000000aa';
const USER_ID = '20000000-0000-4000-8000-0000000000aa';
// Generadas en runtime (como los secretos de test del repo): un literal con
// pinta de contraseña en el código lo detecta el escáner de secretos.
const CONTRASENA_INICIAL = generarContrasenaInicial();
const CONTRASENA_NUEVA = generarContrasenaInicial();

let app: INestApplication;
let cerrar: () => Promise<void>;
let driver: PgliteDriver;

async function insertarUsuarioConAcceso(hash: string): Promise<void> {
  await driver.ejecutarComoAdministrador(
    `insert into public.usuarios
       (id, auth_proveedor, email, nombre_visible, estado, username, dni, password_hash, debe_ofrecer_cambio)
     values
       ('${USER_ID}', 'propio', 'acceso@ejemplo.invalid', 'Usuario Acceso Ficticio', 'activo',
        'uacceso', '99888777', '${hash}', true)
     on conflict (id) do nothing`,
  );
  await driver.ejecutarComoAdministrador(
    `insert into public.usuario_institucion (tenant_id, user_id, estado_validacion)
     values ('${TENANT_ID}', '${USER_ID}', 'validado')
     on conflict (tenant_id, user_id) do nothing`,
  );
  await driver.ejecutarComoAdministrador(
    `insert into public.membresias (tenant_id, user_id, rol)
     values ('${TENANT_ID}', '${USER_ID}', 'profesional')
     on conflict do nothing`,
  );
}

function ingresar(identificador: string, contrasena: string) {
  return request(app.getHttpServer()).post('/v1/auth/ingreso').send({ identificador, contrasena });
}

async function tokenDe(identificador: string, contrasena: string): Promise<string> {
  const res = await ingresar(identificador, contrasena).expect(200);
  return res.body.accessToken;
}

beforeAll(async () => {
  const base = await crearBaseDePrueba();
  await sincronizarPermisos(base.driver);
  const prueba = await crearAppDePrueba({
    driver: base.driver,
    env: { THROTTLE_AUTH_POR_MINUTO: '100000', THROTTLE_GLOBAL_POR_MINUTO: '100000' },
  });
  app = prueba.app;
  cerrar = prueba.cerrar;
  driver = prueba.driver;
  await insertarTenantFicticio(driver, {
    id: TENANT_ID,
    slug: 'colegio-acceso-test',
    nombre: 'Colegio Acceso Test',
  });
  await insertarUsuarioConAcceso(await hashContrasena(CONTRASENA_INICIAL));
}, 120000);

afterAll(async () => {
  await cerrar();
});

describe('POST /v1/auth/ingreso', () => {
  it('ingresa con username y devuelve el flag de primer ingreso', async () => {
    const res = await ingresar('uacceso', CONTRASENA_INICIAL).expect(200);
    expect(res.body.accessToken).toBeDefined();
    expect(res.body.debeOfrecerCambio).toBe(true);
  });

  it('ingresa con el DNI, con o sin puntos', async () => {
    await ingresar('99888777', CONTRASENA_INICIAL).expect(200);
    await ingresar('99.888.777', CONTRASENA_INICIAL).expect(200);
  });

  it('ingresa con el correo sin distinguir mayúsculas', async () => {
    await ingresar('ACCESO@ejemplo.invalid', CONTRASENA_INICIAL).expect(200);
  });

  it('401 uniforme: contraseña errada e identificador inexistente devuelven lo mismo', async () => {
    const errada = await ingresar('uacceso', 'contrasena-errada').expect(401);
    const inexistente = await ingresar('noexiste', 'contrasena-errada').expect(401);
    expect(errada.body.codigo).toBe(inexistente.body.codigo);
    expect(errada.body.codigo).toBe('NO_AUTENTICADO');
  });

  it('tras 5 fallos consecutivos bloquea aunque la contraseña sea correcta', async () => {
    const filas = await driver.consultarComoAdministrador<{ bloqueado_hasta: string | null }>(
      'select bloqueado_hasta from public.usuarios where id = $1',
      [USER_ID],
    );
    expect(filas[0].bloqueado_hasta).toBeNull();
    for (let i = 0; i < 5; i += 1) {
      await ingresar('99888777', 'siempre-errada').expect(401);
    }
    const despues = await driver.consultarComoAdministrador<{ bloqueado_hasta: string | null }>(
      'select bloqueado_hasta from public.usuarios where id = $1',
      [USER_ID],
    );
    expect(despues[0].bloqueado_hasta).not.toBeNull();
    await ingresar('99888777', CONTRASENA_INICIAL).expect(401);
    // Se desbloquea a mano para el resto de la suite.
    await driver.ejecutarComoAdministrador(
      `update public.usuarios set bloqueado_hasta = null, intentos_fallidos = 0 where id = '${USER_ID}'`,
    );
    await ingresar('99888777', CONTRASENA_INICIAL).expect(200);
  });
});

describe('cambio y mantener contraseña', () => {
  it('GET /v1/auth/me expone el flag mientras esté pendiente', async () => {
    const token = await tokenDe('uacceso', CONTRASENA_INICIAL);
    const res = await request(app.getHttpServer())
      .get('/v1/auth/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(res.body.debeOfrecerCambio).toBe(true);
  });

  it('cambiar exige la contraseña actual correcta', async () => {
    const token = await tokenDe('uacceso', CONTRASENA_INICIAL);
    await request(app.getHttpServer())
      .post('/v1/auth/cambiar-contrasena')
      .set('Authorization', `Bearer ${token}`)
      .send({ contrasenaActual: 'no-es', contrasenaNueva: CONTRASENA_NUEVA })
      .expect(401);
  });

  it('cambiar rechaza la nueva sin letra, sin número, sin especial o igual al DNI', async () => {
    const token = await tokenDe('uacceso', CONTRASENA_INICIAL);
    for (const contrasenaNueva of ['12345678!', 'abcdefgh!', 'abc12345', '99888777']) {
      await request(app.getHttpServer())
        .post('/v1/auth/cambiar-contrasena')
        .set('Authorization', `Bearer ${token}`)
        .send({ contrasenaActual: CONTRASENA_INICIAL, contrasenaNueva })
        .expect(422);
    }
  });

  it('cambiar válida baja el flag y la nueva ingresa', async () => {
    const token = await tokenDe('uacceso', CONTRASENA_INICIAL);
    await request(app.getHttpServer())
      .post('/v1/auth/cambiar-contrasena')
      .set('Authorization', `Bearer ${token}`)
      .send({ contrasenaActual: CONTRASENA_INICIAL, contrasenaNueva: CONTRASENA_NUEVA })
      .expect(204);
    const me = await request(app.getHttpServer())
      .get('/v1/auth/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(me.body.debeOfrecerCambio).toBe(false);
    await ingresar('uacceso', CONTRASENA_NUEVA).expect(200);
    await ingresar('uacceso', CONTRASENA_INICIAL).expect(401);
  });

  it('mantener sin el flag puesto responde 422', async () => {
    const token = await tokenDe('uacceso', CONTRASENA_NUEVA);
    await request(app.getHttpServer())
      .post('/v1/auth/mantener-contrasena-inicial')
      .set('Authorization', `Bearer ${token}`)
      .expect(422);
  });

  it('los endpoints de contraseña exigen sesión', async () => {
    await request(app.getHttpServer())
      .post('/v1/auth/cambiar-contrasena')
      .send({ contrasenaActual: 'x', contrasenaNueva: 'y' })
      .expect(401);
    await request(app.getHttpServer()).post('/v1/auth/mantener-contrasena-inicial').expect(401);
  });
});
