import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PgliteDriver } from '../../../src/database/drivers/pglite.driver';
import { DevAuthDriver } from '../../../src/modules/auth/drivers/dev-auth.driver';
import { TENANT_DEMO_ID, TENANT_DEMO_SLUG } from '../../../src/modules/auth/drivers/usuarios-dev';
import { SECRETO_TEST, tokenDev } from '../../helpers';
import { crearAppProfesionales, SCHEMA_A } from '../profesionales/helpers-profesionales';

let app: INestApplication;
let driver: PgliteDriver;
let cerrar: () => Promise<void>;
let correlativo = 100;
const devAuth = new DevAuthDriver(SECRETO_TEST, 'test');

function tokenGoogle(
  userId: string,
  email: string | null,
  opciones: { verificado?: boolean; proveedor?: string } = {},
): string {
  return devAuth.firmar(userId, {
    ...(email === null ? {} : { email }),
    emailVerificado: opciones.verificado ?? true,
    proveedorExterno: opciones.proveedor ?? 'google',
  });
}

function autorizacion(token: string) {
  return { Authorization: `Bearer ${token}` };
}

async function crearProfesionalHabilitado(email: string | null): Promise<string> {
  correlativo += 1;
  const res = await request(app.getHttpServer())
    .post('/v1/profesionales')
    .set('Authorization', `Bearer ${tokenDev('secretaria')}`)
    .send({
      nombre: `Casio${correlativo}`,
      apellido: 'Vinculable',
      matricula: `MP-9${correlativo}`,
      estadoHabilitacion: 'habilitado',
      datosPersonales: {
        email,
        telefono: '+5493884000000',
      },
    })
    .expect(201);
  return res.body.id as string;
}

function vincular(token: string, slug = TENANT_DEMO_SLUG) {
  return request(app.getHttpServer())
    .post('/v1/auth/vincular-google')
    .set(autorizacion(token))
    .send({ tenantSlug: slug });
}

async function precargas(profesionalIds?: string[]) {
  const filas = await driver.consultarComoAdministrador<{
    profesional_id: string;
    email: string | null;
    estado: string;
    user_id: string | null;
    motivo_bloqueo: string | null;
  }>(
    `select profesional_id, email, estado, user_id, motivo_bloqueo
     from ${SCHEMA_A}.precargas_cuenta_profesional
     where ($1::uuid[] is null or profesional_id = any($1::uuid[]))
     order by created_at, profesional_id`,
    [profesionalIds ?? null],
  );
  return filas;
}

async function auditoriaVinculacion(userId?: string) {
  return driver.consultarComoAdministrador<{
    accion: string;
    recurso_id: string | null;
    detalle: unknown;
  }>(
    `select accion, recurso_id, detalle from ${SCHEMA_A}.auditoria
     where accion in ('usuario.generar_automatico', 'usuario.vincular_google')
       and ($1::uuid is null or recurso_id = $1::uuid)
     order by ocurrido_en, id`,
    [userId ?? null],
  );
}

beforeAll(async () => {
  const prueba = await crearAppProfesionales();
  app = prueba.app;
  driver = prueba.driver;
  cerrar = prueba.cerrar;
});

afterAll(async () => {
  await cerrar();
});

describe('ADR 0023: precarga automática al habilitar el legajo', () => {
  it('nace pendiente con email normalizado, no se duplica y se actualiza solo antes de vincular', async () => {
    const profesionalId = await crearProfesionalHabilitado('Mixto.Correo@Ejemplo.INVALID');
    let filas = await precargas([profesionalId]);
    expect(filas).toEqual([
      {
        profesional_id: profesionalId,
        email: 'mixto.correo@ejemplo.invalid',
        estado: 'pendiente',
        user_id: null,
        motivo_bloqueo: null,
      },
    ]);
    let auditoria = await auditoriaVinculacion();
    const generacion = auditoria.filter(
      (x) => x.accion === 'usuario.generar_automatico' && x.recurso_id === profesionalId,
    );
    expect(generacion).toHaveLength(1);
    expect(JSON.stringify(generacion[0].detalle)).toContain('precarga_pendiente');
    expect(JSON.stringify(generacion[0].detalle)).not.toContain('mixto.correo');

    for (const estado of ['no_habilitado', 'habilitado']) {
      await request(app.getHttpServer())
        .patch(`/v1/profesionales/${profesionalId}`)
        .set('Authorization', `Bearer ${tokenDev('secretaria')}`)
        .send({ estadoHabilitacion: estado })
        .expect(200);
    }
    filas = await precargas([profesionalId]);
    expect(filas).toHaveLength(1);

    await request(app.getHttpServer())
      .patch(`/v1/profesionales/${profesionalId}`)
      .set('Authorization', `Bearer ${tokenDev('secretaria')}`)
      .send({ datosPersonales: { email: 'corregido.vinculable@ejemplo.invalid' } })
      .expect(200);
    filas = await precargas([profesionalId]);
    expect(filas[0].email).toBe('corregido.vinculable@ejemplo.invalid');
    auditoria = await auditoriaVinculacion();
    const actualizacion = auditoria.filter(
      (x) =>
        x.accion === 'usuario.generar_automatico' &&
        x.recurso_id === profesionalId &&
        JSON.stringify(x.detalle).includes('precarga_actualizada'),
    );
    expect(actualizacion).toHaveLength(1);
    expect(JSON.stringify(actualizacion[0].detalle)).not.toContain('corregido.vinculable');
  });

  it('un legajo pendiente no genera precarga hasta la primera habilitación', async () => {
    correlativo += 1;
    const res = await request(app.getHttpServer())
      .post('/v1/profesionales')
      .set('Authorization', `Bearer ${tokenDev('secretaria')}`)
      .send({
        nombre: `Pendiente${correlativo}`,
        apellido: 'Vinculable',
        matricula: `MP-8${correlativo}`,
        estadoHabilitacion: 'pendiente',
        datosPersonales: { email: 'pendiente.vinculable@ejemplo.invalid' },
      })
      .expect(201);
    const profesionalId = res.body.id as string;
    expect(await precargas([profesionalId])).toHaveLength(0);

    await request(app.getHttpServer())
      .patch(`/v1/profesionales/${profesionalId}`)
      .set('Authorization', `Bearer ${tokenDev('secretaria')}`)
      .send({ estadoHabilitacion: 'habilitado' })
      .expect(200);
    const filas = await precargas([profesionalId]);
    expect(filas).toHaveLength(1);
    expect(filas[0]).toMatchObject({
      estado: 'pendiente',
      email: 'pendiente.vinculable@ejemplo.invalid',
    });
  });
});

describe('ADR 0023: materialización del primer ingreso con Google', () => {
  it('crea identidad, pertenencia validada, rol profesional y vínculo en una operación idempotente', async () => {
    const email = 'primer.ingreso@ejemplo.invalid';
    const profesionalId = await crearProfesionalHabilitado(email);
    const userId = randomUUID();
    const token = tokenGoogle(userId, `  ${email.toUpperCase()}  `);

    const res = await vincular(token).expect(200);
    expect(res.body).toEqual({ vinculada: true });

    const usuario = await driver.consultarComoAdministrador<{
      auth_proveedor: string;
      email: string | null;
      estado: string;
    }>('select auth_proveedor, email, estado from public.usuarios where id = $1::uuid', [userId]);
    expect(usuario).toEqual([{ auth_proveedor: 'dev', email, estado: 'activo' }]);
    const pertenencia = await driver.consultarComoAdministrador<{ estado_validacion: string }>(
      'select estado_validacion from public.usuario_institucion where tenant_id = $1::uuid and user_id = $2::uuid',
      [TENANT_DEMO_ID, userId],
    );
    expect(pertenencia).toEqual([{ estado_validacion: 'validado' }]);
    const roles = await driver.consultarComoAdministrador<{ rol: string }>(
      `select rol from public.membresias
       where tenant_id = $1::uuid and user_id = $2::uuid and eliminado_en is null`,
      [TENANT_DEMO_ID, userId],
    );
    expect(roles.map((x) => x.rol)).toEqual(['profesional']);
    const profesional = await driver.consultarComoAdministrador<{ user_id: string | null }>(
      `select user_id from ${SCHEMA_A}.profesionales where id = $1::uuid`,
      [profesionalId],
    );
    expect(profesional[0].user_id).toBe(userId);
    const precarga = await precargas([profesionalId]);
    expect(precarga[0]).toMatchObject({
      estado: 'vinculada',
      user_id: userId,
      motivo_bloqueo: null,
    });

    const auditoria = await auditoriaVinculacion(userId);
    expect(JSON.stringify(auditoria)).toContain('vinculada');
    expect(JSON.stringify(auditoria)).not.toContain(email);
    expect(JSON.stringify(auditoria)).not.toContain(token);

    const repetida = await vincular(token).expect(200);
    expect(repetida.body).toEqual({ vinculada: true });
    const auditoriaPosterior = await auditoriaVinculacion(userId);
    expect(JSON.stringify(auditoriaPosterior)).toContain('ya_vinculada');

    const me = await request(app.getHttpServer())
      .get('/v1/auth/me')
      .set(autorizacion(token))
      .expect(200);
    expect(me.body.roles).toContain('profesional');
    expect(me.body.profesionalId).toBe(profesionalId);
  });

  it('reconcilia un registro manual pendiente de la misma cuenta externa sin duplicarlo', async () => {
    const email = 'reconciliada@ejemplo.invalid';
    const profesionalId = await crearProfesionalHabilitado(email);
    const userId = randomUUID();
    await driver.consultarComoAdministrador(
      `insert into public.usuarios(id, auth_proveedor, email, nombre_visible, estado)
       values ($1,'dev',$2,'Registro Manual Ejemplo','pendiente')`,
      [userId, 'captura.manual@ejemplo.invalid'],
    );
    await driver.consultarComoAdministrador(
      `insert into public.usuario_institucion(tenant_id, user_id, estado_validacion)
       values ($1,$2,'pendiente')`,
      [TENANT_DEMO_ID, userId],
    );

    await vincular(tokenGoogle(userId, email)).expect(200);
    const usuarios = await driver.consultarComoAdministrador<{
      email: string | null;
      estado: string;
      nombre_visible: string;
    }>('select email, estado, nombre_visible from public.usuarios where id = $1::uuid', [userId]);
    expect(usuarios).toEqual([
      { email, estado: 'activo', nombre_visible: 'Registro Manual Ejemplo' },
    ]);
    const membresias = await driver.consultarComoAdministrador<{ cantidad: string }>(
      `select count(*)::text as cantidad from public.membresias
       where tenant_id = $1::uuid and user_id = $2::uuid and rol = 'profesional' and eliminado_en is null`,
      [TENANT_DEMO_ID, userId],
    );
    expect(Number(membresias[0].cantidad)).toBe(1);
    const precarga = await precargas([profesionalId]);
    expect(precarga[0].estado).toBe('vinculada');
  });
});

describe('ADR 0023: falla cerrada y respuesta uniforme', () => {
  it('rechaza identidad no Google, email no verificado o email ausente sin tocar la precarga', async () => {
    const profesionalId = await crearProfesionalHabilitado('identidad.invalida@ejemplo.invalid');
    for (const token of [
      tokenGoogle(randomUUID(), 'identidad.invalida@ejemplo.invalid', { proveedor: 'otro' }),
      tokenGoogle(randomUUID(), 'identidad.invalida@ejemplo.invalid', { verificado: false }),
      tokenGoogle(randomUUID(), null),
    ]) {
      const res = await vincular(token).expect(403);
      expect(res.body.codigo).toBe('SIN_PERMISO');
      expect(JSON.stringify(res.body)).not.toContain(profesionalId);
    }
    const filas = await precargas([profesionalId]);
    expect(filas[0]).toMatchObject({ estado: 'pendiente', user_id: null });
    const auditoria = await auditoriaVinculacion();
    expect(JSON.stringify(auditoria)).toContain('identidad_invalida');
  });

  it('sin precarga para el email responde 403 uniforme y audita el motivo técnico sin email', async () => {
    const userId = randomUUID();
    const res = await vincular(tokenGoogle(userId, 'sin.precarga@ejemplo.invalid')).expect(403);
    expect(res.body.codigo).toBe('SIN_PERMISO');
    const auditoria = await auditoriaVinculacion(userId);
    expect(JSON.stringify(auditoria)).toContain('sin_precarga_unica');
    expect(JSON.stringify(auditoria)).not.toContain('sin.precarga@ejemplo.invalid');
    const usuario = await driver.consultarComoAdministrador(
      'select id from public.usuarios where id = $1::uuid',
      [userId],
    );
    expect(usuario).toHaveLength(0);
  });

  it('email ambiguo bloquea las precargas candidatas y no materializa la cuenta', async () => {
    const email = 'ambigua@ejemplo.invalid';
    const a = await crearProfesionalHabilitado(email);
    const b = await crearProfesionalHabilitado(email);
    const userId = randomUUID();
    const res = await vincular(tokenGoogle(userId, email)).expect(403);
    expect(res.body.codigo).toBe('SIN_PERMISO');
    expect(JSON.stringify(res.body)).not.toMatch(/email_ambiguo|ambigua@/);

    const filas = await precargas([a, b]);
    expect(filas).toHaveLength(2);
    for (const fila of filas) {
      expect(fila).toMatchObject({ estado: 'bloqueada', motivo_bloqueo: 'email_ambiguo' });
    }
    expect(
      await driver.consultarComoAdministrador(
        'select id from public.usuarios where id = $1::uuid',
        [userId],
      ),
    ).toHaveLength(0);
    const auditoria = await auditoriaVinculacion(userId);
    expect(JSON.stringify(auditoria)).toContain('email_ambiguo');
  });

  it('un legajo ya vinculado a otro usuario bloquea la precarga', async () => {
    const profesionalId = await crearProfesionalHabilitado('legajo.ocupado@ejemplo.invalid');
    const otroUsuario = randomUUID();
    await driver.consultarComoAdministrador(
      `update ${SCHEMA_A}.profesionales set user_id = $2 where id = $1::uuid`,
      [profesionalId, otroUsuario],
    );
    const userId = randomUUID();
    await vincular(tokenGoogle(userId, 'legajo.ocupado@ejemplo.invalid')).expect(403);
    const filas = await precargas([profesionalId]);
    expect(filas[0]).toMatchObject({ estado: 'bloqueada', motivo_bloqueo: 'legajo_ya_vinculado' });
    const profesional = await driver.consultarComoAdministrador<{ user_id: string | null }>(
      `select user_id from ${SCHEMA_A}.profesionales where id = $1::uuid`,
      [profesionalId],
    );
    expect(profesional[0].user_id).toBe(otroUsuario);
  });

  it('un usuario ya vinculado a otro legajo del tenant bloquea la segunda vinculación', async () => {
    const userId = randomUUID();
    const primero = await crearProfesionalHabilitado('primer.legajo@ejemplo.invalid');
    const segundo = await crearProfesionalHabilitado('segundo.legajo@ejemplo.invalid');
    await driver.consultarComoAdministrador(
      `update ${SCHEMA_A}.profesionales set user_id = $2 where id = $1::uuid`,
      [primero, userId],
    );
    await vincular(tokenGoogle(userId, 'segundo.legajo@ejemplo.invalid')).expect(403);
    const filas = await precargas([segundo]);
    expect(filas[0]).toMatchObject({
      estado: 'bloqueada',
      motivo_bloqueo: 'usuario_en_otro_legajo',
    });
  });

  it('una pertenencia rechazada no se revalida automáticamente', async () => {
    const profesionalId = await crearProfesionalHabilitado('pertenencia.rechazada@ejemplo.invalid');
    const userId = randomUUID();
    await driver.consultarComoAdministrador(
      `insert into public.usuarios(id, auth_proveedor, email, nombre_visible, estado)
       values ($1,'dev','pertenencia.rechazada@ejemplo.invalid','Rechazo Ejemplo','pendiente')`,
      [userId],
    );
    await driver.consultarComoAdministrador(
      `insert into public.usuario_institucion(tenant_id, user_id, estado_validacion)
       values ($1,$2,'rechazado')`,
      [TENANT_DEMO_ID, userId],
    );
    await vincular(tokenGoogle(userId, 'pertenencia.rechazada@ejemplo.invalid')).expect(403);
    const filas = await precargas([profesionalId]);
    expect(filas[0]).toMatchObject({
      estado: 'bloqueada',
      motivo_bloqueo: 'pertenencia_rechazada',
    });
    const pertenencia = await driver.consultarComoAdministrador<{ estado_validacion: string }>(
      'select estado_validacion from public.usuario_institucion where tenant_id = $1::uuid and user_id = $2::uuid',
      [TENANT_DEMO_ID, userId],
    );
    expect(pertenencia[0].estado_validacion).toBe('rechazado');
    const usuario = await driver.consultarComoAdministrador<{ estado: string }>(
      'select estado from public.usuarios where id = $1::uuid',
      [userId],
    );
    expect(usuario[0].estado).toBe('pendiente');
  });

  it('tenant inexistente responde 404 y sin token responde 401', async () => {
    await vincular(tokenGoogle(randomUUID(), 'x@ejemplo.invalid'), 'tenant-inexistente').expect(
      404,
    );
    await request(app.getHttpServer())
      .post('/v1/auth/vincular-google')
      .send({ tenantSlug: TENANT_DEMO_SLUG })
      .expect(401);
  });
});
