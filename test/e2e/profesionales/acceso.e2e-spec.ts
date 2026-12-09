import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { tokenDev } from '../../helpers';
import { crearAppProfesionales, PROF_A1, PROF_B1 } from './helpers-profesionales';

let app: INestApplication;
let cerrar: () => Promise<void>;

type Clave = Parameters<typeof tokenDev>[0];

function como(clave: Clave) {
  return { Authorization: `Bearer ${tokenDev(clave)}` };
}

beforeAll(async () => {
  const prueba = await crearAppProfesionales();
  app = prueba.app;
  cerrar = prueba.cerrar;
});

afterAll(async () => {
  await cerrar();
});

describe('matriz de acceso del módulo profesionales', () => {
  describe('GET /v1/profesionales', () => {
    it.each(['presidencia', 'secretaria', 'tesoreria'] as const)('%s tiene acceso', async (rol) => {
      await request(app.getHttpServer()).get('/v1/profesionales').set(como(rol)).expect(200);
    });
    it.each(['administrador-institucion', 'profesional', 'paciente'] as const)(
      '%s recibe 403',
      async (rol) => {
        await request(app.getHttpServer()).get('/v1/profesionales').set(como(rol)).expect(403);
      },
    );
    it('sin token recibe 401', async () => {
      await request(app.getHttpServer()).get('/v1/profesionales').expect(401);
    });
  });

  describe('POST /v1/profesionales', () => {
    it.each([
      ['presidencia', 'MP-0201'],
      ['secretaria', 'MP-0202'],
    ] as const)('%s tiene acceso', async (rol, matricula) => {
      await request(app.getHttpServer())
        .post('/v1/profesionales')
        .set(como(rol))
        .send({ nombreCompleto: 'Ana Ejemplo', matricula })
        .expect(201);
    });
    it.each(['tesoreria', 'administrador-institucion', 'profesional', 'paciente'] as const)(
      '%s recibe 403',
      async (rol) => {
        await request(app.getHttpServer())
          .post('/v1/profesionales')
          .set(como(rol))
          .send({ nombreCompleto: 'Ana Ejemplo', matricula: 'MP-0299' })
          .expect(403);
      },
    );
    it('sin token recibe 401', async () => {
      await request(app.getHttpServer())
        .post('/v1/profesionales')
        .send({ nombreCompleto: 'Ana Ejemplo', matricula: 'MP-0298' })
        .expect(401);
    });
  });

  describe('GET /v1/profesionales/yo', () => {
    it('profesional tiene acceso', async () => {
      await request(app.getHttpServer())
        .get('/v1/profesionales/yo')
        .set(como('profesional'))
        .expect(200);
    });
    it.each([
      'presidencia',
      'secretaria',
      'tesoreria',
      'administrador-institucion',
      'paciente',
    ] as const)('%s recibe 403', async (rol) => {
      await request(app.getHttpServer()).get('/v1/profesionales/yo').set(como(rol)).expect(403);
    });
    it('sin token recibe 401', async () => {
      await request(app.getHttpServer()).get('/v1/profesionales/yo').expect(401);
    });
  });

  describe('GET /v1/profesionales/{profesionalId}', () => {
    it.each(['presidencia', 'secretaria', 'tesoreria'] as const)('%s tiene acceso', async (rol) => {
      await request(app.getHttpServer())
        .get(`/v1/profesionales/${PROF_A1}`)
        .set(como(rol))
        .expect(200);
    });
    it.each(['administrador-institucion', 'profesional', 'paciente'] as const)(
      '%s recibe 403',
      async (rol) => {
        await request(app.getHttpServer())
          .get(`/v1/profesionales/${PROF_A1}`)
          .set(como(rol))
          .expect(403);
      },
    );
    it('sin token recibe 401', async () => {
      await request(app.getHttpServer()).get(`/v1/profesionales/${PROF_A1}`).expect(401);
    });
  });

  describe('PATCH /v1/profesionales/{profesionalId}', () => {
    it.each([
      ['presidencia', 'habilitado'],
      ['secretaria', 'habilitado'],
    ] as const)('%s tiene acceso', async (rol, estado) => {
      await request(app.getHttpServer())
        .patch(`/v1/profesionales/${PROF_A1}`)
        .set(como(rol))
        .send({ estadoHabilitacion: estado })
        .expect(200);
    });
    it.each(['tesoreria', 'administrador-institucion', 'profesional', 'paciente'] as const)(
      '%s recibe 403',
      async (rol) => {
        await request(app.getHttpServer())
          .patch(`/v1/profesionales/${PROF_A1}`)
          .set(como(rol))
          .send({ estadoHabilitacion: 'pendiente' })
          .expect(403);
      },
    );
    it('sin token recibe 401', async () => {
      await request(app.getHttpServer())
        .patch(`/v1/profesionales/${PROF_A1}`)
        .send({ estadoHabilitacion: 'pendiente' })
        .expect(401);
    });
  });
});

describe('aislamiento entre tenants', () => {
  const cabecerasB = () => ({
    ...como('secretaria-b'),
    'X-Tenant-Slug': 'colegio-demo-b',
  });

  it('secretaria-b no ve el legajo del tenant demo en el listado', async () => {
    const res = await request(app.getHttpServer())
      .get('/v1/profesionales')
      .set(cabecerasB())
      .expect(200);
    expect(res.body.datos.map((x: { id: string }) => x.id)).toEqual([PROF_B1]);
    expect(res.body.datos.map((x: { id: string }) => x.id)).not.toContain(PROF_A1);
  });

  it('secretaria-b recibe 404 uniforme al leer un id de otro tenant', async () => {
    const res = await request(app.getHttpServer())
      .get(`/v1/profesionales/${PROF_A1}`)
      .set(cabecerasB())
      .expect(404);
    expect(res.body.codigo).toBe('NO_ENCONTRADO');
  });

  it('secretaria-b recibe 404 uniforme al editar un id de otro tenant', async () => {
    const res = await request(app.getHttpServer())
      .patch(`/v1/profesionales/${PROF_A1}`)
      .set(cabecerasB())
      .send({ estadoHabilitacion: 'pendiente' })
      .expect(404);
    expect(res.body.codigo).toBe('NO_ENCONTRADO');
  });
});
