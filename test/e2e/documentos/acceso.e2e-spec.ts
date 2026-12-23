import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { tokenDev } from '../../helpers';
import {
  crearAppDocumentos,
  DOC_A1_TITULO,
  PROF_A1,
  PROF_B1,
  TIPO_B_TITULO,
  TIPO_CERTIFICADO,
  TIPO_TITULO,
} from './helpers-documentos';

type Clave = Parameters<typeof tokenDev>[0];

function como(clave: Clave) {
  return { Authorization: `Bearer ${tokenDev(clave)}` };
}

let app: INestApplication;
let cerrar: () => Promise<void>;

beforeAll(async () => {
  const prueba = await crearAppDocumentos();
  app = prueba.app;
  cerrar = prueba.cerrar;
});

afterAll(async () => {
  await cerrar();
});

const LECTURA = ['presidencia', 'secretaria', 'tesoreria'] as const;
const LECTURA_TIPOS = [...LECTURA, 'profesional'] as const;
const SIN_ACCESO = ['administrador-institucion', 'profesional', 'paciente'] as const;
const SIN_ACCESO_TIPOS = ['administrador-institucion', 'paciente'] as const;
const ESCRITURA_TIPOS = ['presidencia', 'secretaria'] as const;
const DENEGADO_TIPOS = [
  'tesoreria',
  'administrador-institucion',
  'profesional',
  'paciente',
] as const;

describe('matriz de acceso del módulo documentos', () => {
  describe('GET /v1/tipos-documento', () => {
    it.each(LECTURA_TIPOS)('%s tiene acceso', async (rol) => {
      await request(app.getHttpServer()).get('/v1/tipos-documento').set(como(rol)).expect(200);
    });
    it.each(SIN_ACCESO_TIPOS)('%s recibe 403', async (rol) => {
      await request(app.getHttpServer()).get('/v1/tipos-documento').set(como(rol)).expect(403);
    });
    it('sin token recibe 401', async () => {
      await request(app.getHttpServer()).get('/v1/tipos-documento').expect(401);
    });
  });

  describe('POST /v1/tipos-documento', () => {
    it.each(ESCRITURA_TIPOS)('%s tiene acceso', async (rol) => {
      await request(app.getHttpServer())
        .post('/v1/tipos-documento')
        .set(como(rol))
        .send({ codigo: `tipo_${rol}`, nombre: 'Tipo de prueba', obligatorio: false })
        .expect(201);
    });
    it.each(DENEGADO_TIPOS)('%s recibe 403', async (rol) => {
      await request(app.getHttpServer())
        .post('/v1/tipos-documento')
        .set(como(rol))
        .send({ codigo: `tipo_denegado_${rol}`, nombre: 'Tipo de prueba', obligatorio: false })
        .expect(403);
    });
    it('sin token recibe 401', async () => {
      await request(app.getHttpServer())
        .post('/v1/tipos-documento')
        .send({ codigo: 'tipo_sin_token', nombre: 'Tipo de prueba', obligatorio: false })
        .expect(401);
    });
  });

  describe('PATCH /v1/tipos-documento/{tipoDocumentoId}', () => {
    it.each(ESCRITURA_TIPOS)('%s tiene acceso', async (rol) => {
      await request(app.getHttpServer())
        .patch(`/v1/tipos-documento/${TIPO_CERTIFICADO}`)
        .set(como(rol))
        .send({ nombre: 'Certificado de antecedentes' })
        .expect(200);
    });
    it.each(DENEGADO_TIPOS)('%s recibe 403', async (rol) => {
      await request(app.getHttpServer())
        .patch(`/v1/tipos-documento/${TIPO_CERTIFICADO}`)
        .set(como(rol))
        .send({ nombre: 'Otro nombre' })
        .expect(403);
    });
    it('sin token recibe 401', async () => {
      await request(app.getHttpServer())
        .patch(`/v1/tipos-documento/${TIPO_CERTIFICADO}`)
        .send({ nombre: 'Otro nombre' })
        .expect(401);
    });
  });

  describe('GET /v1/documentos', () => {
    it.each(LECTURA)('%s tiene acceso', async (rol) => {
      await request(app.getHttpServer()).get('/v1/documentos').set(como(rol)).expect(200);
    });
    it.each(SIN_ACCESO)(
      '%s recibe 403 (el alcance propio no habilita la ruta interna)',
      async (rol) => {
        await request(app.getHttpServer()).get('/v1/documentos').set(como(rol)).expect(403);
      },
    );
    it('sin token recibe 401', async () => {
      await request(app.getHttpServer()).get('/v1/documentos').expect(401);
    });
  });

  describe('POST /v1/documentos', () => {
    it.each(LECTURA)('%s tiene acceso', async (rol) => {
      await request(app.getHttpServer())
        .post('/v1/documentos')
        .set(como(rol))
        .send({
          profesionalId: PROF_A1,
          tipoDocumentoId: TIPO_CERTIFICADO,
          anio: 2020 + LECTURA.indexOf(rol),
        })
        .expect(201);
    });
    it.each(SIN_ACCESO)('%s recibe 403', async (rol) => {
      await request(app.getHttpServer())
        .post('/v1/documentos')
        .set(como(rol))
        .send({
          profesionalId: PROF_A1,
          tipoDocumentoId: TIPO_CERTIFICADO,
          anio: 2026,
        })
        .expect(403);
    });
    it('sin token recibe 401', async () => {
      await request(app.getHttpServer())
        .post('/v1/documentos')
        .send({
          profesionalId: PROF_A1,
          tipoDocumentoId: TIPO_CERTIFICADO,
          anio: 2026,
        })
        .expect(401);
    });
  });

  describe('PATCH /v1/documentos/{documentoId}', () => {
    it.each(LECTURA)('%s tiene acceso', async (rol) => {
      await request(app.getHttpServer())
        .patch(`/v1/documentos/${DOC_A1_TITULO}`)
        .set(como(rol))
        .send({ anio: 2025 })
        .expect(200);
    });
    it.each(SIN_ACCESO)('%s recibe 403', async (rol) => {
      await request(app.getHttpServer())
        .patch(`/v1/documentos/${DOC_A1_TITULO}`)
        .set(como(rol))
        .send({ anio: 2025 })
        .expect(403);
    });
    it('sin token recibe 401', async () => {
      await request(app.getHttpServer())
        .patch(`/v1/documentos/${DOC_A1_TITULO}`)
        .send({ anio: 2025 })
        .expect(401);
    });
  });

  describe('GET /v1/documentos/faltantes', () => {
    it.each(LECTURA)('%s tiene acceso', async (rol) => {
      await request(app.getHttpServer()).get('/v1/documentos/faltantes').set(como(rol)).expect(200);
    });
    it.each(SIN_ACCESO)('%s recibe 403', async (rol) => {
      await request(app.getHttpServer()).get('/v1/documentos/faltantes').set(como(rol)).expect(403);
    });
    it('sin token recibe 401', async () => {
      await request(app.getHttpServer()).get('/v1/documentos/faltantes').expect(401);
    });
  });
});

describe('aislamiento entre tenants (secretaria-b)', () => {
  it('no ve los tipos del tenant demo en el listado', async () => {
    const res = await request(app.getHttpServer())
      .get('/v1/tipos-documento')
      .set(como('secretaria-b'))
      .expect(200);
    expect(res.body.datos).toHaveLength(1);
    expect(res.body.datos[0].id).toBe(TIPO_B_TITULO);
  });

  it('no ve los documentos del tenant demo', async () => {
    const res = await request(app.getHttpServer())
      .get('/v1/documentos')
      .set(como('secretaria-b'))
      .expect(200);
    expect(res.body.datos).toHaveLength(0);
  });

  it('editar un tipo del tenant demo responde 404', async () => {
    await request(app.getHttpServer())
      .patch(`/v1/tipos-documento/${TIPO_TITULO}`)
      .set(como('secretaria-b'))
      .send({ nombre: 'Nombre válido' })
      .expect(404);
  });

  it('editar un documento del tenant demo responde 404', async () => {
    await request(app.getHttpServer())
      .patch(`/v1/documentos/${DOC_A1_TITULO}`)
      .set(como('secretaria-b'))
      .send({ anio: 2025 })
      .expect(404);
  });

  it('registrar un documento de un profesional del tenant demo responde 422', async () => {
    await request(app.getHttpServer())
      .post('/v1/documentos')
      .set(como('secretaria-b'))
      .send({
        profesionalId: PROF_A1,
        tipoDocumentoId: TIPO_B_TITULO,
        anio: 2026,
      })
      .expect(422);
  });

  it('registrar un documento a un profesional propio con tipo ajeno responde 422', async () => {
    await request(app.getHttpServer())
      .post('/v1/documentos')
      .set(como('secretaria-b'))
      .send({
        profesionalId: PROF_B1,
        tipoDocumentoId: TIPO_TITULO,
        anio: 2026,
      })
      .expect(422);
  });

  it('los faltantes del tenant demo no aparecen en el tenant B', async () => {
    const res = await request(app.getHttpServer())
      .get('/v1/documentos/faltantes')
      .set(como('secretaria-b'))
      .expect(200);
    for (const fila of res.body.datos) {
      expect(fila.profesional.matricula).not.toMatch(/^MP-000/);
    }
  });
});
