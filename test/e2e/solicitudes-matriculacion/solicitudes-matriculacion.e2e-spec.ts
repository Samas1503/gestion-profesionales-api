import './entorno-de-prueba';
import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { tokenDev } from '../../helpers';
import { PgliteDriver } from '../../../src/database/drivers/pglite.driver';
import { TENANT_DEMO_SLUG } from '../../../src/modules/auth/drivers/usuarios-dev';
import { crearAppSolicitudes, SCHEMA_A } from './entorno-solicitudes';

type Clave = Parameters<typeof tokenDev>[0];

let app: INestApplication;
let driver: PgliteDriver;
let cerrar: () => Promise<void>;

function como(clave: Clave) {
  return { Authorization: `Bearer ${tokenDev(clave)}` };
}

function cuerpoSolicitud(nombre = 'Nadia Ejemplo') {
  return {
    nombreCompleto: nombre,
    email: `${nombre.split(' ')[0].toLowerCase()}@ejemplo.invalid`,
    telefono: '+5493884000000',
    documentos: [{ tipo: 'titulo', detalle: 'Título declarado ficticio' }, { tipo: 'diploma' }],
  };
}

function enviarPublica(
  cuerpo: Record<string, unknown> = cuerpoSolicitud(),
  clave: string = randomUUID(),
  slug = TENANT_DEMO_SLUG,
) {
  return request(app.getHttpServer())
    .post(`/v1/publico/${slug}/solicitudes-matriculacion`)
    .set('Idempotency-Key', clave)
    .send(cuerpo);
}

async function solicitudesEnBase(): Promise<
  {
    id: string;
    nombre_completo: string;
    email: string;
    estado: string;
    profesional_id: string | null;
  }[]
> {
  return driver.consultarComoAdministrador(
    `select id, nombre_completo, email, estado, profesional_id
     from ${SCHEMA_A}.solicitudes_matriculacion order by created_at, id`,
  );
}

async function ultimaSolicitud() {
  const filas = await driver.consultarComoAdministrador<{ id: string }>(
    `select id from ${SCHEMA_A}.solicitudes_matriculacion
     order by created_at desc, id desc limit 1`,
  );
  return filas[0].id;
}

beforeAll(async () => {
  const prueba = await crearAppSolicitudes();
  app = prueba.app;
  driver = prueba.driver;
  cerrar = prueba.cerrar;
});

afterAll(async () => {
  await cerrar();
});

describe('HU-3.8 y HU-3.9: envío público, minimización, idempotencia y validación', () => {
  it('sin Idempotency-Key o con clave inválida responde 428 sin escribir', async () => {
    const antes = await solicitudesEnBase();
    const sinClave = await request(app.getHttpServer())
      .post(`/v1/publico/${TENANT_DEMO_SLUG}/solicitudes-matriculacion`)
      .send(cuerpoSolicitud())
      .expect(428);
    expect(sinClave.body.codigo).toBe('IDEMPOTENCIA_REQUERIDA');
    await enviarPublica(cuerpoSolicitud(), 'no-es-uuid').expect(428);
    expect(await solicitudesEnBase()).toHaveLength(antes.length);
  });

  it('registra en nueva con email normalizado, responde cuerpo mínimo y audita sin datos personales', async () => {
    const cuerpo = {
      ...cuerpoSolicitud('Nadia Ejemplo'),
      email: '  NADIA@EJEMPLO.INVALID  ',
    };
    const res = await enviarPublica(cuerpo).expect(201);
    expect(res.body).toEqual({ recibida: true });
    expect(res.headers['cache-control']).toBe('no-store');

    const filas = await solicitudesEnBase();
    const creada = filas.find((f) => f.nombre_completo === 'Nadia Ejemplo');
    expect(creada).toMatchObject({ estado: 'nueva', email: 'nadia@ejemplo.invalid' });
    const docs = await driver.consultarComoAdministrador<{ tipo: string; detalle: string | null }>(
      `select tipo, detalle from ${SCHEMA_A}.solicitud_matriculacion_documentos
       where solicitud_id = $1::uuid order by created_at, id`,
      [creada!.id],
    );
    expect([...docs].sort((a, b) => a.tipo.localeCompare(b.tipo))).toEqual([
      { tipo: 'diploma', detalle: null },
      { tipo: 'titulo', detalle: 'Título declarado ficticio' },
    ]);

    const auditoria = await driver.consultarComoAdministrador<{ detalle: unknown; diff: unknown }>(
      `select detalle, diff from ${SCHEMA_A}.auditoria
       where accion = 'solicitud_matriculacion.registrar' order by ocurrido_en desc, id desc limit 1`,
    );
    expect(JSON.stringify(auditoria[0])).not.toContain('Nadia');
    expect(JSON.stringify(auditoria[0])).not.toContain('nadia@ejemplo.invalid');
    expect(JSON.stringify(auditoria[0])).not.toContain('+5493884000000');
  });

  it('repetir la misma clave y cuerpo devuelve replay sin duplicar; cuerpo distinto da 409', async () => {
    const clave = randomUUID();
    const cuerpo = cuerpoSolicitud('Irene Ejemplo');
    const antes = await solicitudesEnBase();
    const primera = await enviarPublica(cuerpo, clave).expect(201);
    const replay = await enviarPublica(cuerpo, clave).expect(201);
    expect(replay.body).toEqual(primera.body);
    expect((await solicitudesEnBase()).length).toBe(antes.length + 1);

    const conflicto = await enviarPublica(cuerpoSolicitud('Irene Distinta'), clave).expect(409);
    expect(conflicto.body.codigo).toBe('IDEMPOTENCIA_CONFLICTO');
  });

  it('rechaza formatos inválidos y un slug desconocido da 404 sin enumeración', async () => {
    await enviarPublica({ ...cuerpoSolicitud('Malo Ejemplo'), telefono: '3884000000' }).expect(400);
    await enviarPublica({ ...cuerpoSolicitud('Malo Ejemplo'), documentos: [] }).expect(400);
    const res = await enviarPublica(cuerpoSolicitud(), randomUUID(), 'slug-inexistente').expect(
      404,
    );
    expect(res.body.codigo).toBe('NO_ENCONTRADO');
  });
});

describe('HU-3.10: lectura interna auditada y permisos', () => {
  let idLectura: string;

  beforeAll(async () => {
    await enviarPublica(cuerpoSolicitud('Lectura Ejemplo')).expect(201);
    idLectura = await ultimaSolicitud();
  });

  it.each(['presidencia', 'secretaria'] as const)(
    '%s lista y lee el detalle completo',
    async (rol) => {
      const lista = await request(app.getHttpServer())
        .get('/v1/solicitudes-matriculacion?estado=nueva&limite=50')
        .set(como(rol))
        .expect(200);
      const item = lista.body.datos.find((x: { id: string }) => x.id === idLectura);
      expect(item).toMatchObject({ estado: 'nueva', email: 'lectura@ejemplo.invalid' });

      const detalle = await request(app.getHttpServer())
        .get(`/v1/solicitudes-matriculacion/${idLectura}`)
        .set(como(rol))
        .expect(200);
      expect(detalle.body).toMatchObject({
        id: idLectura,
        nombreCompleto: 'Lectura Ejemplo',
        email: 'lectura@ejemplo.invalid',
        telefono: '+5493884000000',
        estado: 'nueva',
        profesionalId: null,
      });
      expect(detalle.body.documentos).toHaveLength(2);
    },
  );

  it.each(['tesoreria', 'administrador-institucion', 'profesional', 'paciente'] as const)(
    '%s no lee solicitudes',
    async (rol) => {
      await request(app.getHttpServer())
        .get('/v1/solicitudes-matriculacion')
        .set(como(rol))
        .expect(403);
      await request(app.getHttpServer())
        .get(`/v1/solicitudes-matriculacion/${idLectura}`)
        .set(como(rol))
        .expect(403);
    },
  );

  it('sin token recibe 401 y secretaria-b no ve la solicitud del tenant demo', async () => {
    await request(app.getHttpServer()).get('/v1/solicitudes-matriculacion').expect(401);
    await request(app.getHttpServer())
      .get(`/v1/solicitudes-matriculacion/${idLectura}`)
      .set(como('secretaria-b'))
      .expect(404);
  });

  it('la lectura audita conteo y nombres de filtro, sin valores personales', async () => {
    await request(app.getHttpServer())
      .get('/v1/solicitudes-matriculacion?estado=nueva&limite=2')
      .set(como('presidencia'))
      .expect(200);
    const filas = await driver.consultarComoAdministrador<{ detalle: Record<string, unknown> }>(
      `select detalle from ${SCHEMA_A}.auditoria
       where origen = 'dominio' and accion = 'solicitud_matriculacion.leer' and recurso_id is null
       order by ocurrido_en desc, id desc limit 1`,
    );
    expect(filas[0].detalle).toMatchObject({ cantidad: 2, filtros: ['estado'] });
    const texto = JSON.stringify(filas[0]);
    expect(texto).not.toContain('Lectura Ejemplo');
    expect(texto).not.toContain('lectura@ejemplo.invalid');
    expect(texto).not.toContain('nueva');
  });
});

describe('HU-3.11 y HU-3.12: resolución, alta transaccional y finalidad', () => {
  it('valida la combinación resolución/motivo/matrícula', async () => {
    await enviarPublica(cuerpoSolicitud('Combos Ejemplo')).expect(201);
    const id = await ultimaSolicitud();
    const resolver = (body: Record<string, unknown>) =>
      request(app.getHttpServer())
        .post(`/v1/solicitudes-matriculacion/${id}/resolver`)
        .set(como('secretaria'))
        .send(body);
    await resolver({ resolucion: 'aprobada' }).expect(400);
    await resolver({ resolucion: 'observada' }).expect(400);
    await resolver({
      resolucion: 'observada',
      motivo: 'Falta título',
      matricula: 'MP-9001',
    }).expect(400);
    await resolver({ resolucion: 'rechazada' }).expect(400);
  });

  it('nueva puede observarse, no observarse dos veces, y luego aprobarse creando el legajo pendiente', async () => {
    await enviarPublica(cuerpoSolicitud('Aprobar Ejemplo')).expect(201);
    const id = await ultimaSolicitud();
    const observada = await request(app.getHttpServer())
      .post(`/v1/solicitudes-matriculacion/${id}/resolver`)
      .set(como('presidencia'))
      .send({ resolucion: 'observada', motivo: 'Presentar diploma original' })
      .expect(200);
    expect(observada.body).toMatchObject({
      estado: 'observada',
      motivoResolucion: 'Presentar diploma original',
    });

    const repetida = await request(app.getHttpServer())
      .post(`/v1/solicitudes-matriculacion/${id}/resolver`)
      .set(como('presidencia'))
      .send({ resolucion: 'observada', motivo: 'Otro motivo' })
      .expect(409);
    expect(repetida.body.codigo).toBe('ESTADO_INVALIDO');

    const aprobada = await request(app.getHttpServer())
      .post(`/v1/solicitudes-matriculacion/${id}/resolver`)
      .set(como('secretaria'))
      .send({ resolucion: 'aprobada', matricula: 'MP-9000', motivo: 'Documentación verificada' })
      .expect(200);
    expect(aprobada.body).toMatchObject({ estado: 'aprobada' });
    expect(aprobada.body.profesionalId).toBeTruthy();
    expect(aprobada.body.resueltaEn).toBeTruthy();

    const profesionalId = aprobada.body.profesionalId as string;
    const profesional = await driver.consultarComoAdministrador<{
      nombre_completo: string;
      matricula: string;
      estado_habilitacion: string;
    }>(
      `select nombre_completo, matricula, estado_habilitacion from ${SCHEMA_A}.profesionales
       where id = $1::uuid`,
      [profesionalId],
    );
    expect(profesional[0]).toEqual({
      nombre_completo: 'Aprobar Ejemplo',
      matricula: 'MP-9000',
      estado_habilitacion: 'pendiente',
    });
    const datos = await driver.consultarComoAdministrador<{ email: string; telefono: string }>(
      `select email, telefono from ${SCHEMA_A}.profesionales_datos_personales
       where profesional_id = $1::uuid`,
      [profesionalId],
    );
    expect(datos[0]).toEqual({ email: 'aprobar@ejemplo.invalid', telefono: '+5493884000000' });

    const acciones = await driver.consultarComoAdministrador<{ accion: string; detalle: unknown }>(
      `select accion, detalle from ${SCHEMA_A}.auditoria
       where recurso_id in ($1::uuid, $2::uuid) order by ocurrido_en, id`,
      [id, profesionalId],
    );
    expect(acciones.map((a) => a.accion)).toEqual(
      expect.arrayContaining([
        'solicitud_matriculacion.resolver',
        'profesional.crear',
        'datos_personales.editar',
      ]),
    );
    expect(JSON.stringify(acciones)).not.toContain('aprobar@ejemplo.invalid');
    expect(JSON.stringify(acciones)).not.toContain('+5493884000000');

    const final = await request(app.getHttpServer())
      .post(`/v1/solicitudes-matriculacion/${id}/resolver`)
      .set(como('secretaria'))
      .send({ resolucion: 'rechazada', motivo: 'Cierre posterior' })
      .expect(409);
    expect(final.body.codigo).toBe('SOLICITUD_YA_RESUELTA');
  });

  it('matrícula duplicada da 409 y revierte el alta sin dejar la solicitud resuelta', async () => {
    await enviarPublica(cuerpoSolicitud('Duplicada Ejemplo')).expect(201);
    const id = await ultimaSolicitud();
    const antes = await driver.consultarComoAdministrador<{ cantidad: string }>(
      `select count(*)::text as cantidad from ${SCHEMA_A}.profesionales where matricula = 'MP-9000'`,
    );
    expect(Number(antes[0].cantidad)).toBe(1);

    const res = await request(app.getHttpServer())
      .post(`/v1/solicitudes-matriculacion/${id}/resolver`)
      .set(como('secretaria'))
      .send({ resolucion: 'aprobada', matricula: 'MP-9000' })
      .expect(409);
    expect(res.body.codigo).toBe('MATRICULA_DUPLICADA');
    const despues = await driver.consultarComoAdministrador<{ cantidad: string }>(
      `select count(*)::text as cantidad from ${SCHEMA_A}.profesionales where matricula = 'MP-9000'`,
    );
    expect(Number(despues[0].cantidad)).toBe(1);
    const solicitud = await driver.consultarComoAdministrador<{
      estado: string;
      profesional_id: string | null;
    }>(
      `select estado, profesional_id from ${SCHEMA_A}.solicitudes_matriculacion where id = $1::uuid`,
      [id],
    );
    expect(solicitud[0]).toEqual({ estado: 'nueva', profesional_id: null });
  });

  it('rechazada es final y conserva motivo sin crear legajo', async () => {
    await enviarPublica(cuerpoSolicitud('Rechazo Ejemplo')).expect(201);
    const id = await ultimaSolicitud();
    const res = await request(app.getHttpServer())
      .post(`/v1/solicitudes-matriculacion/${id}/resolver`)
      .set(como('presidencia'))
      .send({ resolucion: 'rechazada', motivo: 'No corresponde a este Colegio' })
      .expect(200);
    expect(res.body).toMatchObject({
      estado: 'rechazada',
      motivoResolucion: 'No corresponde a este Colegio',
      profesionalId: null,
    });
    await request(app.getHttpServer())
      .post(`/v1/solicitudes-matriculacion/${id}/resolver`)
      .set(como('presidencia'))
      .send({ resolucion: 'aprobada', matricula: 'MP-9002' })
      .expect(409)
      .expect((r) => expect(r.body.codigo).toBe('SOLICITUD_YA_RESUELTA'));
  });

  it.each(['tesoreria', 'administrador-institucion', 'profesional', 'paciente'] as const)(
    '%s no puede resolver',
    async (rol) => {
      await enviarPublica(cuerpoSolicitud(`Permiso ${rol}`)).expect(201);
      const id = await ultimaSolicitud();
      await request(app.getHttpServer())
        .post(`/v1/solicitudes-matriculacion/${id}/resolver`)
        .set(como(rol))
        .send({ resolucion: 'rechazada', motivo: 'No corresponde' })
        .expect(403);
    },
  );
});
