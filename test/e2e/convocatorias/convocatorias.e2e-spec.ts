import './entorno-de-prueba';
import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import {
  crearAppDePrueba,
  crearBaseDePrueba,
  insertarDatosAuthDePrueba,
  tokenDev,
} from '../../helpers';
import {
  TENANT_DEMO_ID,
  TENANT_DEMO_SLUG,
  USUARIOS_DEV,
} from '../../../src/modules/auth/drivers/usuarios-dev';
import { PgliteDriver } from '../../../src/database/drivers/pglite.driver';
import { nombreSchemaTenant } from '../../../src/database/provisionamiento/schema-nombre';

const SLUG = TENANT_DEMO_SLUG;
const PROFESIONAL_ID = '30000000-0000-4000-8000-000000000301';
const COSTO_CERO_DE_PRUEBA = '0.00';

let app: INestApplication;
let driver: PgliteDriver;
let cerrar: () => Promise<void>;

beforeAll(async () => {
  const base = await crearBaseDePrueba();
  const prueba = await crearAppDePrueba({ driver: base.driver });
  app = prueba.app;
  driver = prueba.driver;
  cerrar = prueba.cerrar;
  await insertarDatosAuthDePrueba(driver);

  const schema = nombreSchemaTenant(TENANT_DEMO_ID, TENANT_DEMO_SLUG);
  await driver.ejecutarComoAdministrador(
    `insert into ${schema}.profesionales(
       id, tenant_id, user_id, nombre_completo, matricula, estado_habilitacion, es_prueba
     ) values(
       '${PROFESIONAL_ID}', '${TENANT_DEMO_ID}', '${USUARIOS_DEV.profesional}',
       'Ana Ejemplo Ficticia', 'MP-FIC-001', 'habilitado', true
     )`,
  );
  await driver.ejecutarComoAdministrador(
    `insert into ${schema}.profesionales_datos_personales(
       tenant_id, profesional_id, email, telefono
     ) values(
       '${TENANT_DEMO_ID}', '${PROFESIONAL_ID}', 'ana.ficticia@example.invalid', '+5490000000000'
     )`,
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

async function crearCurso(publicado = true): Promise<string> {
  const res = await admin('secretaria', 'post', '/v1/contenidos')
    .send({ tipo: 'curso', titulo: `Curso ficticio ${randomUUID()}`, publicado })
    .expect(201);
  return res.body.id as string;
}

function convocatoriaActiva(overrides: Record<string, unknown> = {}) {
  return {
    apertura: new Date(Date.now() - 60_000).toISOString(),
    cierre: new Date(Date.now() + 24 * 60 * 60_000).toISOString(),
    cupo: 2,
    destinatarios: ['matriculados', 'no_matriculados', 'estudiantes'],
    costo: COSTO_CERO_DE_PRUEBA,
    ...overrides,
  };
}

async function configurarConvocatoria(
  contenidoId: string,
  overrides: Record<string, unknown> = {},
): Promise<void> {
  await admin('secretaria', 'put', `/v1/contenidos/${contenidoId}/convocatoria`)
    .send(convocatoriaActiva(overrides))
    .expect(200);
}

function inscripcionExterna(nombre: string, sufijo: string) {
  return {
    tipoInscripto: 'no_matriculado',
    nombreCompleto: nombre,
    email: `inscripto.${sufijo}@example.invalid`,
    telefono: `+549100000${sufijo}`,
  };
}

describe('convocatorias, disertantes e inscripciones e2e', () => {
  it('gestiona disertantes externos con lista, lectura, edición y borrado lógico', async () => {
    const creado = await admin('secretaria', 'post', '/v1/disertantes')
      .send({
        nombreCompleto: 'Dora Ejemplo Ficticia',
        tituloProfesional: 'Docente invitada ficticia',
        presentacion: 'Trayectoria ficticia para pruebas',
      })
      .expect(201);
    expect(creado.body.esExterno).toBe(true);

    const id = creado.body.id as string;
    const lista = await admin('presidencia', 'get', '/v1/disertantes').expect(200);
    expect(lista.body.datos.some((d: { id: string }) => d.id === id)).toBe(true);

    const editado = await admin('presidencia', 'patch', `/v1/disertantes/${id}`)
      .send({ presentacion: 'Presentación ficticia actualizada' })
      .expect(200);
    expect(editado.body.presentacion).toBe('Presentación ficticia actualizada');

    await admin('secretaria', 'delete', `/v1/disertantes/${id}?motivo=motivo%20ficticio`).expect(
      204,
    );
    await admin('secretaria', 'get', `/v1/disertantes/${id}`).expect(404);
  });

  it('configura convocatoria, valida ventana y expone solo la vista pública permitida', async () => {
    const contenidoId = await crearCurso(true);
    await configurarConvocatoria(contenidoId, { cupo: 3 });

    const leida = await admin(
      'presidencia',
      'get',
      `/v1/contenidos/${contenidoId}/convocatoria`,
    ).expect(200);
    expect(leida.body.contenidoId).toBe(contenidoId);
    expect(leida.body.cupo).toBe(3);
    expect(leida.body.costo).toBe(COSTO_CERO_DE_PRUEBA);

    const publico = await request(app.getHttpServer())
      .get(`/v1/publico/${SLUG}/contenidos/${contenidoId}`)
      .expect(200);
    expect(publico.body.convocatoria.cupo).toBe(3);
    expect(publico.body.convocatoria.costo).toBe(COSTO_CERO_DE_PRUEBA);
    expect(publico.body.disertantes).toEqual([]);
    expect(publico.body.inscripciones).toBeUndefined();
    expect(publico.body.inscriptos).toBeUndefined();
  });

  it('rechaza convocatoria en evento y apertura posterior al cierre', async () => {
    const evento = await admin('secretaria', 'post', '/v1/contenidos')
      .send({ tipo: 'evento', titulo: `Evento ficticio ${randomUUID()}`, publicado: true })
      .expect(201);
    await admin('secretaria', 'put', `/v1/contenidos/${evento.body.id}/convocatoria`)
      .send(convocatoriaActiva())
      .expect(422);

    const curso = await crearCurso(true);
    const ahora = Date.now();
    await admin('secretaria', 'put', `/v1/contenidos/${curso}/convocatoria`)
      .send(
        convocatoriaActiva({
          apertura: new Date(ahora + 60_000).toISOString(),
          cierre: new Date(ahora).toISOString(),
        }),
      )
      .expect(400);
  });

  it('asigna disertantes ordenados y el detalle público no expone vínculos internos', async () => {
    const contenidoId = await crearCurso(true);
    const d1 = await admin('secretaria', 'post', '/v1/disertantes')
      .send({ nombreCompleto: 'Elena Ejemplo Ficticia', tituloProfesional: 'Docente ficticia' })
      .expect(201);
    const d2 = await admin('secretaria', 'post', '/v1/disertantes')
      .send({ nombreCompleto: 'Luis Ejemplo Ficticio', tituloProfesional: 'Invitado ficticio' })
      .expect(201);

    const asignados = await admin('secretaria', 'put', `/v1/contenidos/${contenidoId}/disertantes`)
      .send({ disertantes: [d2.body.id, d1.body.id] })
      .expect(200);
    expect(asignados.body.map((d: { orden: number }) => d.orden)).toEqual([0, 1]);
    expect(asignados.body[0].esExterno).toBe(true);

    const publico = await request(app.getHttpServer())
      .get(`/v1/publico/${SLUG}/contenidos/${contenidoId}`)
      .expect(200);
    expect(
      publico.body.disertantes.map((d: { nombreCompleto: string }) => d.nombreCompleto),
    ).toEqual(['Luis Ejemplo Ficticio', 'Elena Ejemplo Ficticia']);
    expect(publico.body.disertantes[0].profesionalId).toBeUndefined();
    expect(publico.body.disertantes[0].esExterno).toBeUndefined();
  });

  it('inscribe manualmente, impide duplicados y controla el cupo', async () => {
    const contenidoId = await crearCurso(true);
    await configurarConvocatoria(contenidoId, { cupo: 2 });

    const primera = await admin('secretaria', 'post', `/v1/contenidos/${contenidoId}/inscripciones`)
      .set('Idempotency-Key', randomUUID())
      .send(inscripcionExterna('Marta Ejemplo Ficticia', '0001'))
      .expect(201);
    expect(primera.body.estado).toBe('registrada');
    expect(primera.body.estadoCobro).toBe('pendiente');

    await admin('secretaria', 'post', `/v1/contenidos/${contenidoId}/inscripciones`)
      .set('Idempotency-Key', randomUUID())
      .send({
        ...inscripcionExterna('Otra Marta Ficticia', '0001'),
        nombreCompleto: 'Otra Persona Ficticia',
      })
      .expect(409)
      .expect((r) => {
        if (r.body.codigo !== 'INSCRIPCION_EXISTENTE') throw new Error('codigo inesperado');
      });

    await admin('secretaria', 'post', `/v1/contenidos/${contenidoId}/inscripciones`)
      .set('Idempotency-Key', randomUUID())
      .send(inscripcionExterna('Nora Ejemplo Ficticia', '0002'))
      .expect(201);

    const sinCupo = await admin('secretaria', 'post', `/v1/contenidos/${contenidoId}/inscripciones`)
      .set('Idempotency-Key', randomUUID())
      .send(inscripcionExterna('Olga Ejemplo Ficticia', '0003'))
      .expect(409);
    expect(sinCupo.body.codigo).toBe('CONVOCATORIA_SIN_CUPO');

    const resumen = await admin(
      'tesoreria',
      'get',
      `/v1/contenidos/${contenidoId}/inscripciones/resumen`,
    ).expect(200);
    expect(resumen.body.ocupadas).toBe(2);
    expect(resumen.body.disponibles).toBe(0);
  });

  it('rechaza fuera de destinatarios, fuera de término y sin convocatoria', async () => {
    // HU-3A.4: el tipo de inscripto no está en los destinatarios de la convocatoria.
    const restringido = await crearCurso(true);
    await configurarConvocatoria(restringido, { destinatarios: ['matriculados'] });
    const fueraDestinatario = await admin(
      'secretaria',
      'post',
      `/v1/contenidos/${restringido}/inscripciones`,
    )
      .set('Idempotency-Key', randomUUID())
      .send(inscripcionExterna('Paula Ejemplo Ficticia', '0010'))
      .expect(409);
    expect(fueraDestinatario.body.codigo).toBe('DESTINATARIO_NO_HABILITADO');

    // HU-3A.5: la ventana apertura/cierre ya venció.
    const vencido = await crearCurso(true);
    await configurarConvocatoria(vencido, {
      apertura: new Date(Date.now() - 48 * 60 * 60_000).toISOString(),
      cierre: new Date(Date.now() - 24 * 60 * 60_000).toISOString(),
    });
    const fueraTermino = await admin(
      'secretaria',
      'post',
      `/v1/contenidos/${vencido}/inscripciones`,
    )
      .set('Idempotency-Key', randomUUID())
      .send(inscripcionExterna('Paula Ejemplo Ficticia', '0011'))
      .expect(409);
    expect(fueraTermino.body.codigo).toBe('CONVOCATORIA_CERRADA');

    // El curso no tiene convocatoria configurada.
    const sinConvocatoria = await crearCurso(true);
    const sinConv = await admin(
      'secretaria',
      'post',
      `/v1/contenidos/${sinConvocatoria}/inscripciones`,
    )
      .set('Idempotency-Key', randomUUID())
      .send(inscripcionExterna('Paula Ejemplo Ficticia', '0012'))
      .expect(404);
    expect(sinConv.body.codigo).toBe('CONVOCATORIA_NO_ENCONTRADA');
  });

  it('exige idempotencia y no permite inscripción manual al profesional', async () => {
    const contenidoId = await crearCurso(true);
    await configurarConvocatoria(contenidoId);

    await admin('secretaria', 'post', `/v1/contenidos/${contenidoId}/inscripciones`)
      .send(inscripcionExterna('Marta Ejemplo Ficticia', '0004'))
      .expect(428);

    const prohibido = await admin(
      'profesional',
      'post',
      `/v1/contenidos/${contenidoId}/inscripciones`,
    )
      .set('Idempotency-Key', randomUUID())
      .send({ tipoInscripto: 'matriculado', profesionalId: PROFESIONAL_ID })
      .expect(403);
    expect(prohibido.body.codigo).toBe('SIN_PERMISO');
  });

  it('autoinscribe al profesional con idempotencia y lista solo sus inscripciones', async () => {
    const contenidoId = await crearCurso(true);
    await configurarConvocatoria(contenidoId, { cupo: 2 });

    const clave = randomUUID();
    const creada = await admin(
      'profesional',
      'post',
      `/v1/contenidos/${contenidoId}/inscripciones/yo`,
    )
      .set('Idempotency-Key', clave)
      .send({})
      .expect(201);
    expect(creada.body.tipoInscripto).toBe('matriculado');
    expect(creada.body.profesionalId).toBe(PROFESIONAL_ID);

    const repetida = await admin(
      'profesional',
      'post',
      `/v1/contenidos/${contenidoId}/inscripciones/yo`,
    )
      .set('Idempotency-Key', clave)
      .send({})
      .expect(201);
    expect(repetida.body.id).toBe(creada.body.id);

    const propias = await admin('profesional', 'get', '/v1/inscripciones/yo').expect(200);
    expect(propias.body.datos.some((i: { id: string }) => i.id === creada.body.id)).toBe(true);
    expect(
      propias.body.datos.every(
        (i: { profesionalId: string }) => i.profesionalId === PROFESIONAL_ID,
      ),
    ).toBe(true);

    const duplicada = await admin(
      'profesional',
      'post',
      `/v1/contenidos/${contenidoId}/inscripciones/yo`,
    )
      .set('Idempotency-Key', randomUUID())
      .send({})
      .expect(409);
    expect(duplicada.body.codigo).toBe('INSCRIPCION_EXISTENTE');

    // El detalle por id admite el alcance propio: la propia responde 200 y un
    // id inexistente o ajeno el mismo 404 uniforme.
    const detallePropio = await admin(
      'profesional',
      'get',
      `/v1/inscripciones/${creada.body.id}`,
    ).expect(200);
    expect(detallePropio.body.id).toBe(creada.body.id);
    expect(detallePropio.body.profesionalId).toBe(PROFESIONAL_ID);
    await admin('profesional', 'get', `/v1/inscripciones/${randomUUID()}`).expect(404);
  });

  it('confirma y cancela inscripciones, liberando cupo', async () => {
    const contenidoId = await crearCurso(true);
    await configurarConvocatoria(contenidoId, { cupo: 1 });
    const inscrita = await admin(
      'secretaria',
      'post',
      `/v1/contenidos/${contenidoId}/inscripciones`,
    )
      .set('Idempotency-Key', randomUUID())
      .send(inscripcionExterna('Paula Ejemplo Ficticia', '0005'))
      .expect(201);

    const confirmada = await admin('presidencia', 'patch', `/v1/inscripciones/${inscrita.body.id}`)
      .send({ estado: 'confirmada' })
      .expect(200);
    expect(confirmada.body.estado).toBe('confirmada');

    const cancelada = await admin('secretaria', 'patch', `/v1/inscripciones/${inscrita.body.id}`)
      .send({ estado: 'cancelada', motivoCancelacion: 'Cancelación ficticia de prueba' })
      .expect(200);
    expect(cancelada.body.estado).toBe('cancelada');
    expect(cancelada.body.canceladaEn).toBeTruthy();

    const resumen = await admin(
      'secretaria',
      'get',
      `/v1/contenidos/${contenidoId}/inscripciones/resumen`,
    ).expect(200);
    expect(resumen.body.ocupadas).toBe(0);
    expect(resumen.body.canceladas).toBe(1);
  });

  it('tesoreria registra cobro exactamente una vez y emite comprobante interno', async () => {
    const contenidoId = await crearCurso(true);
    await configurarConvocatoria(contenidoId, { cupo: 2 });
    const inscrita = await admin(
      'secretaria',
      'post',
      `/v1/contenidos/${contenidoId}/inscripciones`,
    )
      .set('Idempotency-Key', randomUUID())
      .send(inscripcionExterna('Rosa Ejemplo Ficticia', '0006'))
      .expect(201);

    const cobro = await admin('tesoreria', 'post', `/v1/inscripciones/${inscrita.body.id}/cobro`)
      .set('Idempotency-Key', randomUUID())
      .send({ medioPago: 'medio ficticio' })
      .expect(201);
    expect(cobro.body.tipo).toBe('interno_no_fiscal');
    expect(cobro.body.inscripcionId).toBe(inscrita.body.id);
    expect(cobro.body.numero).toBeTruthy();

    const detalle = await admin('tesoreria', 'get', `/v1/inscripciones/${inscrita.body.id}`).expect(
      200,
    );
    expect(detalle.body.estado).toBe('confirmada');
    expect(detalle.body.estadoCobro).toBe('registrado');
    expect(detalle.body.comprobante.id).toBe(cobro.body.id);

    const repetido = await admin('tesoreria', 'post', `/v1/inscripciones/${inscrita.body.id}/cobro`)
      .set('Idempotency-Key', randomUUID())
      .send({ medioPago: 'medio ficticio' })
      .expect(409);
    expect(repetido.body.codigo).toBe('COBRO_YA_REGISTRADO');
  });

  it('secretaria no cobra y público no accede a inscripciones', async () => {
    const contenidoId = await crearCurso(true);
    await configurarConvocatoria(contenidoId);
    const inscrita = await admin(
      'secretaria',
      'post',
      `/v1/contenidos/${contenidoId}/inscripciones`,
    )
      .set('Idempotency-Key', randomUUID())
      .send(inscripcionExterna('Sara Ejemplo Ficticia', '0007'))
      .expect(201);

    await admin('secretaria', 'post', `/v1/inscripciones/${inscrita.body.id}/cobro`)
      .set('Idempotency-Key', randomUUID())
      .send({ medioPago: 'medio ficticio' })
      .expect(403);
    await request(app.getHttpServer())
      .get(`/v1/contenidos/${contenidoId}/inscripciones`)
      .expect(401);
  });
});
