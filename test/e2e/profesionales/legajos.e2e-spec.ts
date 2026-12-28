import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PgliteDriver } from '../../../src/database/drivers/pglite.driver';
import { tokenDev } from '../../helpers';
import { crearAppProfesionales, PROF_A1, PROF_A2, SCHEMA_A } from './helpers-profesionales';

let app: INestApplication;
let driver: PgliteDriver;
let cerrar: () => Promise<void>;

function como(clave: Parameters<typeof tokenDev>[0]) {
  return { Authorization: `Bearer ${tokenDev(clave)}` };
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

describe('HU-1.1: listado autorizado de profesionales', () => {
  it('presidencia lista una página ordenada y solo del tenant', async () => {
    const res = await request(app.getHttpServer())
      .get('/v1/profesionales?limite=2')
      .set(como('presidencia'))
      .expect(200);
    expect(res.body.datos).toHaveLength(2);
    expect(res.body.datos.map((x: { nombreCompleto: string }) => x.nombreCompleto)).toEqual([
      'Ana Ejemplo',
      'Bruno Ficticio',
    ]);
    expect(res.body.datos[0]).toEqual({
      id: expect.any(String),
      nombreCompleto: 'Ana Ejemplo',
      matricula: 'MP-0001',
      estadoHabilitacion: 'habilitado',
    });
    expect(typeof res.body.siguienteCursor).toBe('string');

    const segunda = await request(app.getHttpServer())
      .get(`/v1/profesionales?limite=2&cursor=${encodeURIComponent(res.body.siguienteCursor)}`)
      .set(como('presidencia'))
      .expect(200);
    expect(segunda.body.datos).toHaveLength(1);
    expect(segunda.body.datos[0].nombreCompleto).toBe('Carla Muestra');
    expect(segunda.body.siguienteCursor).toBeNull();
  });

  it.each([
    ['ana', ['Ana Ejemplo']],
    ['MP-0002', ['Bruno Ficticio']],
    ['bruno', ['Bruno Ficticio']],
  ])('filtra q %s como prefijo sin distinguir mayúsculas', async (q, esperados) => {
    const res = await request(app.getHttpServer())
      .get(`/v1/profesionales?q=${encodeURIComponent(q)}`)
      .set(como('secretaria'))
      .expect(200);
    expect(res.body.datos.map((x: { nombreCompleto: string }) => x.nombreCompleto)).toEqual(
      esperados,
    );
  });

  it('filtra por estadoHabilitacion', async () => {
    const res = await request(app.getHttpServer())
      .get('/v1/profesionales?estadoHabilitacion=pendiente')
      .set(como('tesoreria'))
      .expect(200);
    expect(res.body.datos).toHaveLength(1);
    expect(res.body.datos[0].matricula).toBe('MP-0002');
  });
});

describe('HU-1.2: alta de legajo con la adenda', () => {
  it('secretaria crea con datos completos, deriva nombreCompleto y responde 201 con Location', async () => {
    const res = await request(app.getHttpServer())
      .post('/v1/profesionales')
      .set(como('secretaria'))
      .send({
        nombre: 'Delfina',
        apellido: 'Prueba',
        matricula: 'MP-0010',
        fechaAltaMatricula: '2024-02-20',
        fotoUrl: 'https://ejemplo.invalid/foto.jpg',
        lugarAtencion: 'Consultorio Ejemplo 10',
        datos: { cohorte: 'ficticia', anioIngreso: 2024, activa: true, observacion: null },
        datosPersonales: {
          dni: '00.000.010',
          fechaNacimiento: '1992-03-04',
          telefono: '+540000000000',
          email: 'delfina.ejemplo@ejemplo.invalid',
          domicilio: 'Calle Ejemplo 110',
        },
      })
      .expect(201);

    expect(res.headers.location).toBe(`/v1/profesionales/${res.body.id}`);
    expect(res.body).toMatchObject({
      nombreCompleto: 'Delfina Prueba',
      nombre: 'Delfina',
      apellido: 'Prueba',
      matricula: 'MP-0010',
      estadoHabilitacion: 'pendiente',
      fechaAltaMatricula: '2024-02-20',
      fotoUrl: 'https://ejemplo.invalid/foto.jpg',
      lugarAtencion: 'Consultorio Ejemplo 10',
      credencial: null,
      formacion: [],
      datosPersonales: {
        dni: '00.000.010',
        fechaNacimiento: '1992-03-04',
        telefono: '+540000000000',
        email: 'delfina.ejemplo@ejemplo.invalid',
        domicilio: 'Calle Ejemplo 110',
      },
    });
    expect(res.body).not.toHaveProperty('especialidades');
    expect(res.body.documentacion).toEqual({ presentados: 0, faltantes: 2 });
  });

  it('la matrícula repetida del tenant responde 409 MATRICULA_DUPLICADA', async () => {
    const res = await request(app.getHttpServer())
      .post('/v1/profesionales')
      .set(como('presidencia'))
      .send({ nombreCompleto: 'Otra Persona', matricula: 'MP-0001' })
      .expect(409);
    expect(res.body.codigo).toBe('MATRICULA_DUPLICADA');
  });
});

describe('HU-1.3: cambio de habilitación y edición', () => {
  it('presidencia cambia el estado y queda auditoría de dominio sin valores personales', async () => {
    const res = await request(app.getHttpServer())
      .patch(`/v1/profesionales/${PROF_A2}`)
      .set(como('presidencia'))
      .send({ estadoHabilitacion: 'habilitado' })
      .expect(200);
    expect(res.body.estadoHabilitacion).toBe('habilitado');

    const filas = await driver.consultarComoAdministrador<{
      accion: string;
      recurso_id: string;
      detalle: Record<string, unknown>;
      diff: Record<string, unknown> | null;
    }>(
      `select accion, recurso_id, detalle, diff from ${SCHEMA_A}.auditoria
       where origen='dominio' and recurso_id=$1 and accion in ('profesional.actualizar','profesional.cambiar_habilitacion')
       order by ocurrido_en`,
      [PROF_A2],
    );
    expect(filas.map((f) => f.accion)).toEqual(
      expect.arrayContaining(['profesional.actualizar', 'profesional.cambiar_habilitacion']),
    );
    for (const fila of filas) {
      expect(JSON.stringify(fila.detalle)).not.toContain('Bruno');
      expect(JSON.stringify(fila.diff)).not.toContain('Bruno');
      expect(JSON.stringify(fila.diff)).not.toContain('00.000.002');
    }
  });

  it('la edición a una matrícula repetida responde 409 MATRICULA_DUPLICADA', async () => {
    const res = await request(app.getHttpServer())
      .patch(`/v1/profesionales/${PROF_A2}`)
      .set(como('secretaria'))
      .send({ matricula: 'MP-0001' })
      .expect(409);
    expect(res.body.codigo).toBe('MATRICULA_DUPLICADA');
  });

  it('carga y actualiza la localidad estructurada del legajo (ADR 0032)', async () => {
    // Alta con localidad declarada: queda en el legajo interno.
    const alta = await request(app.getHttpServer())
      .post('/v1/profesionales')
      .set(como('secretaria'))
      .send({
        nombreCompleto: 'Gimena Prueba Ficticia',
        matricula: 'MP-FIC-LOC-1',
        localidad: 'Ciudad Ficticia Norte',
      })
      .expect(201);
    expect(alta.body.localidad).toBe('Ciudad Ficticia Norte');

    // Edición: reemplazo y luego borrado del dato con null explícito.
    const editada = await request(app.getHttpServer())
      .patch(`/v1/profesionales/${alta.body.id}`)
      .set(como('presidencia'))
      .send({ localidad: 'Ciudad Ficticia Sur' })
      .expect(200);
    expect(editada.body.localidad).toBe('Ciudad Ficticia Sur');

    const sinDato = await request(app.getHttpServer())
      .patch(`/v1/profesionales/${alta.body.id}`)
      .set(como('presidencia'))
      .send({ localidad: null })
      .expect(200);
    expect(sinDato.body.localidad).toBeNull();

    // La localidad no se deriva de lugarAtencion: editar uno no mueve el otro.
    const conLugar = await request(app.getHttpServer())
      .patch(`/v1/profesionales/${alta.body.id}`)
      .set(como('presidencia'))
      .send({ lugarAtencion: 'Consultorio Ficticio 99, Ciudad Ficticia Norte' })
      .expect(200);
    expect(conLugar.body.localidad).toBeNull();
    expect(conLugar.body.lugarAtencion).toBe('Consultorio Ficticio 99, Ciudad Ficticia Norte');

    // Validación de formato: vacío o de un carácter responde 400.
    await request(app.getHttpServer())
      .patch(`/v1/profesionales/${alta.body.id}`)
      .set(como('presidencia'))
      .send({ localidad: 'x' })
      .expect(400);
  });
});

describe('detalle interno completo', () => {
  it('incluye campos de la adenda, documentación, credencial, formación y Cache-Control no-store', async () => {
    const res = await request(app.getHttpServer())
      .get(`/v1/profesionales/${PROF_A1}`)
      .set(como('secretaria'))
      .expect(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body).toMatchObject({
      id: PROF_A1,
      nombreCompleto: 'Ana Ejemplo',
      matricula: 'MP-0001',
      estadoHabilitacion: 'habilitado',
      nombre: 'Ana',
      apellido: 'Ejemplo',
      fechaAltaMatricula: '2020-01-15',
      fotoUrl: null,
      lugarAtencion: 'Consultorio Ejemplo 1',
      datos: { cohorte: 'ficticia' },
      documentacion: { presentados: 1, faltantes: 1 },
      credencial: { id: expect.any(String), emitidaEn: expect.any(String) },
    });
    expect(res.body).not.toHaveProperty('especialidades');
    expect(res.body.userId).toBe('20000000-0000-4000-8000-000000000005');
    expect(Date.parse(res.body.creadoEn)).not.toBeNaN();
    expect(Date.parse(res.body.actualizadoEn)).not.toBeNaN();
    expect(res.body.formacion[0]).toMatchObject({
      tipo: 'diploma',
      titulo: 'Podólogo Universitario',
      institucion: 'Universidad Ejemplo',
      anio: 2015,
      horas: null,
      tieneRespaldo: true,
    });
  });
});

describe('HU-1.14: legajo propio', () => {
  it('el profesional lee su legajo ampliado, faltantes, formación y datos personales auditados', async () => {
    const res = await request(app.getHttpServer())
      .get('/v1/profesionales/yo')
      .set(como('profesional'))
      .expect(200);

    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body).toMatchObject({
      id: PROF_A1,
      nombreCompleto: 'Ana Ejemplo',
      matricula: 'MP-0001',
      estadoHabilitacion: 'habilitado',
      datosPersonales: {
        dni: '00.000.001',
        fechaNacimiento: '1990-01-02',
        telefono: '+540000000000',
        email: 'ana.ejemplo@ejemplo.invalid',
        domicilio: 'Calle Ejemplo 123',
      },
    });
    expect(res.body).not.toHaveProperty('datos');
    expect(res.body.documentacionFaltante.map((x: { codigo: string }) => x.codigo)).toContain(
      'documento_identidad',
    );
    expect(res.body.documentacionFaltante.map((x: { codigo: string }) => x.codigo)).not.toContain(
      'titulo',
    );
    expect(res.body.formacion).toHaveLength(1);
    expect(res.body.formacion[0]).toMatchObject({
      titulo: 'Podólogo Universitario',
      institucion: 'Universidad Ejemplo',
      tieneRespaldo: true,
    });

    const lecturas = await driver.consultarComoAdministrador<{
      detalle: Record<string, unknown>;
      actor_user_id: string;
    }>(
      `select detalle, actor_user_id from ${SCHEMA_A}.auditoria
       where origen='dominio' and accion='datos_personales.leer' and recurso_id=$1
         and actor_user_id='20000000-0000-4000-8000-000000000005'`,
      [PROF_A1],
    );
    expect(lecturas.length).toBeGreaterThanOrEqual(1);
    expect(lecturas[0].detalle).toEqual({});
  });

  it('profesional sin legajo vinculado recibe 403 PROFESIONAL_NO_VINCULADO', async () => {
    const res = await request(app.getHttpServer())
      .get('/v1/profesionales/yo')
      .set(como('profesional-sin-legajo'))
      .expect(403);
    expect(res.body.codigo).toBe('PROFESIONAL_NO_VINCULADO');
  });

  it('la ruta yo no se interpreta como profesionalId', async () => {
    const res = await request(app.getHttpServer())
      .get('/v1/profesionales/yo')
      .set(como('profesional'))
      .expect(200);
    expect(res.body.id).toBe(PROF_A1);
  });

  it('el profesional no puede leer el detalle interno de otro legajo', async () => {
    const res = await request(app.getHttpServer())
      .get(`/v1/profesionales/${PROF_A2}`)
      .set(como('profesional'))
      .expect(403);
    expect(res.body.codigo).toBe('SIN_PERMISO');
  });
});
