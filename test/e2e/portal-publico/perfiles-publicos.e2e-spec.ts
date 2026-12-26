import './entorno-de-prueba';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { crearAppDePrueba, tokenDev } from '../../helpers';
import { USUARIOS_DEV, type ClaveUsuarioDev } from '../../../src/modules/auth/drivers/usuarios-dev';
import {
  clavesProhibidas,
  prepararEscenarioPortalPublico,
  PROF_ANA,
  PROF_B1,
  PROF_CARLA,
  SLUG,
  SLUG_B,
} from './escenario';

let app: INestApplication;
let cerrar: () => Promise<void>;

beforeAll(async () => {
  const { crearBaseDePrueba } = await import('../../helpers');
  const base = await crearBaseDePrueba();
  await prepararEscenarioPortalPublico(base.driver);
  const prueba = await crearAppDePrueba({ driver: base.driver });
  app = prueba.app;
  cerrar = prueba.cerrar;
});

afterAll(async () => {
  await cerrar();
});

const perfiles = (slug: string, query = '') =>
  request(app.getHttpServer()).get(`/v1/publico/${slug}/profesionales${query}`);
const perfil = (slug: string, id: string) =>
  request(app.getHttpServer()).get(`/v1/publico/${slug}/profesionales/${id}`);

describe('listPerfilesPublicos', () => {
  it('devuelve solo habilitados con la lista blanca de campos y Cache-Control', async () => {
    const res = await perfiles(SLUG).expect(200);
    expect(res.headers['cache-control']).toBe('public, max-age=60');
    const ids = res.body.datos.map((d: { id: string }) => d.id);
    expect(ids).toContain(PROF_ANA);
    expect(ids).not.toContain(PROF_CARLA); // no habilitada
    for (const item of res.body.datos) {
      expect(Object.keys(item).sort()).toEqual([
        'estadoHabilitacion',
        'fotoUrl',
        'id',
        'localidad',
        'matricula',
        'nombreCompleto',
      ]);
    }
  });

  it('no contiene claves prohibidas en ningún nivel del JSON', async () => {
    const res = await perfiles(SLUG).expect(200);
    expect(clavesProhibidas(res.body)).toEqual([]);
  });

  it('q por prefijo filtra y q corta devuelve 400', async () => {
    const res = await perfiles(SLUG, '?q=Bruno').expect(200);
    expect(res.body.datos).toHaveLength(1);
    expect(res.body.datos[0].nombreCompleto).toBe('Bruno Ejemplo');
    await perfiles(SLUG, '?q=B').expect(400);
  });

  it('pagina con cursor sin repetir elementos', async () => {
    const primera = await perfiles(SLUG, '?limite=1').expect(200);
    expect(primera.body.siguienteCursor).toBeTruthy();
    const segunda = await perfiles(
      SLUG,
      `?limite=1&cursor=${encodeURIComponent(primera.body.siguienteCursor)}`,
    ).expect(200);
    expect(segunda.body.datos).toHaveLength(1);
    expect(segunda.body.datos[0].id).not.toBe(primera.body.datos[0].id);
  });

  it('aisla tenants: el listado del tenant B no incluye a los del demo', async () => {
    const res = await perfiles(SLUG_B).expect(200);
    expect(res.body.datos.map((d: { id: string }) => d.id)).toEqual([PROF_B1]);
  });

  it('slug desconocido devuelve 404 NO_ENCONTRADO', async () => {
    const res = await perfiles('slug-inexistente').expect(404);
    expect(res.body.codigo).toBe('NO_ENCONTRADO');
  });

  it('con token de cualquier rol la respuesta es la misma que sin token', async () => {
    const sinToken = (await perfiles(SLUG).expect(200)).body;
    for (const clave of Object.keys(USUARIOS_DEV) as ClaveUsuarioDev[]) {
      const res = await request(app.getHttpServer())
        .get(`/v1/publico/${SLUG}/profesionales`)
        .set('Authorization', `Bearer ${tokenDev(clave)}`)
        .expect(200);
      expect(res.body).toEqual(sinToken);
    }
  });
});

describe('getPerfilPublico', () => {
  it('devuelve el resumen más la formación con tieneRespaldo y sin id ni documentoId', async () => {
    const res = await perfil(SLUG, PROF_ANA).expect(200);
    expect(res.headers['cache-control']).toBe('public, max-age=60');
    expect(res.body.id).toBe(PROF_ANA);
    expect(res.body.nombreCompleto).toBe('Ana Ejemplo');
    expect(Array.isArray(res.body.formacion)).toBe(true);
    expect(res.body.formacion.length).toBe(3);
    // RN-1.21: diploma antes que curso; solo entran filas validadas.
    const [diploma, diplomaSinFecha, curso] = res.body.formacion;
    expect(diploma.tipo).toBe('diploma');
    expect(diploma.tieneRespaldo).toBe(true);
    expect(diplomaSinFecha.tipo).toBe('diploma');
    expect(diplomaSinFecha.fecha).toBeNull();
    expect(curso.tipo).toBe('curso');
    expect(curso.institucion).toBe('Instituto Ejemplo');
    expect(curso.tieneRespaldo).toBe(false);
    expect(JSON.stringify(res.body.formacion)).not.toContain('Curso pendiente');
    for (const f of res.body.formacion) {
      expect(f).not.toHaveProperty('id');
      expect(f).not.toHaveProperty('documentoId');
    }
  });

  it('no contiene claves prohibidas en ningún nivel del JSON', async () => {
    const res = await perfil(SLUG, PROF_ANA).expect(200);
    expect(clavesProhibidas(res.body)).toEqual([]);
    expect(res.body).not.toHaveProperty('lugarAtencion');
  });

  it('expone localidad declarada en el detalle y null en el listado sin dato', async () => {
    const detalle = await perfil(SLUG, PROF_ANA).expect(200);
    expect(detalle.body.localidad).toBe('San Salvador de Jujuy');
    // RN-3.23: nunca se filtran domicilio, dirección exacta ni modalidad domiciliaria.
    expect(JSON.stringify(detalle.body)).not.toContain('Consultorio Ejemplo');
    expect(JSON.stringify(detalle.body)).not.toContain('Calle Ejemplo');

    const listado = await perfiles(SLUG, '?q=Bruno').expect(200);
    expect(listado.body.datos[0].localidad).toBeNull();
  });

  it('no habilitado, inexistente, de otro tenant y slug desconocido: mismo 404', async () => {
    const inexistenteId = '31000000-0000-4000-8000-000000009999';
    const cuerpos: Record<string, unknown>[] = [];
    for (const hacer of [
      () => perfil(SLUG, PROF_CARLA), // no habilitada
      () => perfil(SLUG, inexistenteId), // inexistente
      () => perfil(SLUG, PROF_B1), // de otro tenant
      () => perfil('slug-inexistente', PROF_ANA), // slug desconocido
    ]) {
      const res = await hacer().expect(404);
      expect(res.body.codigo).toBe('NO_ENCONTRADO');
      // instance y requestId varían por diseño (la ruta es distinta);
      // el resto del cuerpo del problema tiene que ser idéntico.
      const { requestId: _r, instance: _i, ...resto } = res.body;
      cuerpos.push(resto);
    }
    for (const cuerpo of cuerpos) expect(cuerpo).toEqual(cuerpos[0]);
  });

  it('id que no es uuid devuelve 400', async () => {
    await perfil(SLUG, 'no-es-uuid').expect(400);
  });

  it('con token de cualquier rol la respuesta es la misma que sin token', async () => {
    const sinToken = (await perfil(SLUG, PROF_ANA).expect(200)).body;
    for (const clave of Object.keys(USUARIOS_DEV) as ClaveUsuarioDev[]) {
      const res = await request(app.getHttpServer())
        .get(`/v1/publico/${SLUG}/profesionales/${PROF_ANA}`)
        .set('Authorization', `Bearer ${tokenDev(clave)}`)
        .expect(200);
      expect(res.body).toEqual(sinToken);
    }
  });
});
