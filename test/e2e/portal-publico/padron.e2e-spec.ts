import './entorno-de-prueba';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { crearAppDePrueba, tokenDev } from '../../helpers';
import { USUARIOS_DEV, type ClaveUsuarioDev } from '../../../src/modules/auth/drivers/usuarios-dev';
import { PgliteDriver } from '../../../src/database/drivers/pglite.driver';
import {
  clavesProhibidas,
  prepararEscenarioPortalPublico,
  SCHEMA_DEMO,
  SLUG,
  SLUG_B,
} from './escenario';

let app: INestApplication;
let driver: PgliteDriver;
let cerrar: () => Promise<void>;

beforeAll(async () => {
  const { crearBaseDePrueba } = await import('../../helpers');
  const base = await crearBaseDePrueba();
  await prepararEscenarioPortalPublico(base.driver);
  const prueba = await crearAppDePrueba({ driver: base.driver });
  app = prueba.app;
  driver = prueba.driver;
  cerrar = prueba.cerrar;
});

afterAll(async () => {
  await cerrar();
});

const padron = (slug: string, query = '') =>
  request(app.getHttpServer()).get(`/v1/publico/${slug}/padron${query}`);

describe('HU-3.1 — Padrón solo habilitados', () => {
  it('devuelve 200 solo con habilitados, sin id, con Cache-Control public, max-age=60', async () => {
    const res = await padron(SLUG).expect(200);
    expect(res.headers['cache-control']).toBe('public, max-age=60');
    expect(Array.isArray(res.body.datos)).toBe(true);
    const matriculas = res.body.datos.map((d: { matricula: string }) => d.matricula);
    expect(matriculas).toContain('MP-0001');
    expect(matriculas).toContain('MP-0002');
    expect(matriculas).not.toContain('MP-0003'); // no habilitada
    for (const item of res.body.datos) {
      expect(Object.keys(item).sort()).toEqual(['localidad', 'matricula', 'nombreCompleto']);
      expect(item).not.toHaveProperty('id');
    }
  });

  it('expone localidad declarada o null, nunca lugarAtencion ni dirección exacta', async () => {
    const res = await padron(SLUG).expect(200);
    const ana = res.body.datos.find((d: { matricula: string }) => d.matricula === 'MP-0001');
    const bruno = res.body.datos.find((d: { matricula: string }) => d.matricula === 'MP-0002');
    // RN-3.23/RN-3.24: la localidad estructurada se expone; null si no está informada.
    expect(ana.localidad).toBe('San Salvador de Jujuy');
    expect(bruno.localidad).toBeNull();
    // El texto libre de lugar_atencion jamás se filtra, ni siquiera como parte de otro campo.
    expect(JSON.stringify(res.body)).not.toContain('Consultorio Ejemplo');
  });

  it('cuando el habilitado pasa a no_habilitado, la respuesta ya no lo incluye', async () => {
    await driver.consultarComoAdministrador(
      `update "${SCHEMA_DEMO}".profesionales set estado_habilitacion = 'no_habilitado'
       where matricula = 'MP-0002'`,
    );
    const res = await padron(SLUG).expect(200);
    const matriculas = res.body.datos.map((d: { matricula: string }) => d.matricula);
    expect(matriculas).not.toContain('MP-0002');
    await driver.consultarComoAdministrador(
      `update "${SCHEMA_DEMO}".profesionales set estado_habilitacion = 'habilitado'
       where matricula = 'MP-0002'`,
    );
  });

  it('no contiene claves prohibidas en ningún nivel del JSON', async () => {
    const res = await padron(SLUG).expect(200);
    expect(clavesProhibidas(res.body)).toEqual([]);
  });

  it('aisla tenants: el padrón del tenant B no incluye a los del demo', async () => {
    const res = await padron(SLUG_B).expect(200);
    const matriculas = res.body.datos.map((d: { matricula: string }) => d.matricula);
    expect(matriculas).toEqual(['MP-0009']);
  });
});

describe('HU-3.2 — Búsqueda exacta por matrícula', () => {
  it('matrícula exacta devuelve un resultado', async () => {
    const res = await padron(SLUG, '?matricula=MP-0001').expect(200);
    expect(res.body.datos).toHaveLength(1);
    expect(res.body.datos[0].matricula).toBe('MP-0001');
  });

  it('matrícula normalizada: minúsculas y espacios dan el mismo resultado', async () => {
    const res = await padron(SLUG, '?matricula=mp-0001').expect(200);
    expect(res.body.datos).toHaveLength(1);
  });

  it('inexistente y no habilitada devuelven la misma lista vacía', async () => {
    const inexistente = await padron(SLUG, '?matricula=MP-9999').expect(200);
    const noHabilitada = await padron(SLUG, '?matricula=MP-0003').expect(200);
    expect(inexistente.body.datos).toEqual([]);
    expect(noHabilitada.body.datos).toEqual([]);
    expect(inexistente.body).toEqual(noHabilitada.body);
  });

  it('matrícula con caracteres inválidos devuelve 400', async () => {
    await padron(SLUG, '?matricula=MP%200001').expect(400);
  });
});

describe('Búsqueda por prefijo q y paginación', () => {
  it('q por prefijo de nombre encuentra a los habilitados', async () => {
    const res = await padron(SLUG, '?q=Ana').expect(200);
    const nombres = res.body.datos.map((d: { nombreCompleto: string }) => d.nombreCompleto);
    expect(nombres).toContain('Ana Ejemplo');
    expect(nombres).not.toContain('Bruno Ejemplo');
  });

  it('q por prefijo de matrícula', async () => {
    const res = await padron(SLUG, '?q=MP-00').expect(200);
    expect(res.body.datos.length).toBeGreaterThanOrEqual(2);
  });

  it('q de un solo carácter devuelve 400', async () => {
    const res = await padron(SLUG, '?q=A').expect(400);
    expect(res.body.codigo).toBe('SOLICITUD_INVALIDA');
  });

  it('pagina con cursor sin repetir elementos', async () => {
    const primera = await padron(SLUG, '?limite=1').expect(200);
    expect(primera.body.datos).toHaveLength(1);
    expect(primera.body.siguienteCursor).toBeTruthy();
    const segunda = await padron(
      SLUG,
      `?limite=1&cursor=${encodeURIComponent(primera.body.siguienteCursor)}`,
    ).expect(200);
    expect(segunda.body.datos).toHaveLength(1);
    expect(segunda.body.datos[0].matricula).not.toBe(primera.body.datos[0].matricula);
  });

  it('cursor inválido devuelve 400', async () => {
    await padron(SLUG, '?cursor=no-es-un-cursor').expect(400);
  });
});

describe('Acceso con y sin token', () => {
  it('sin token funciona', async () => {
    await padron(SLUG).expect(200);
  });

  it('con token de cualquier rol de USUARIOS_DEV la respuesta es la misma', async () => {
    const sinToken = (await padron(SLUG).expect(200)).body;
    for (const clave of Object.keys(USUARIOS_DEV) as ClaveUsuarioDev[]) {
      const res = await request(app.getHttpServer())
        .get(`/v1/publico/${SLUG}/padron`)
        .set('Authorization', `Bearer ${tokenDev(clave)}`)
        .expect(200);
      expect(res.body).toEqual(sinToken);
    }
  });
});

describe('404 uniforme', () => {
  it('slug desconocido devuelve 404 NO_ENCONTRADO', async () => {
    const res = await padron('slug-inexistente').expect(404);
    expect(res.body.codigo).toBe('NO_ENCONTRADO');
    // El tenant desconocido no se distingue de un recurso inexistente:
    // mismo type, title, status, detail y codigo que un 404 de negocio
    // (instance y requestId varían porque la ruta es otra).
    expect(res.body.type).toBe('urn:problema:no_encontrado');
    expect(res.body.status).toBe(404);
  });
});
