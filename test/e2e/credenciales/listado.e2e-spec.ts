import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PgliteDriver } from '../../../src/database/drivers/pglite.driver';
import { tokenDev } from '../../helpers';
import {
  crearAppCredenciales,
  PROF_A1,
  PROF_A2,
  PROF_B1,
  SCHEMA_A,
  SCHEMA_B,
} from './helpers-credenciales';

type Clave = Parameters<typeof tokenDev>[0];

const PROF_B2 = '31000000-0000-4000-8000-000000000102';

const CLAVES_ITEM = [
  'profesionalId',
  'nombreCompleto',
  'matricula',
  'fotoUrl',
  'emitidaEn',
  'urlVerificacion',
  'estadoHabilitacion',
];

let app: INestApplication;
let driver: PgliteDriver;
let cerrar: () => Promise<void>;

function como(clave: Clave) {
  return { Authorization: `Bearer ${tokenDev(clave)}` };
}

function expectItemMinimo(item: Record<string, unknown>): void {
  expect(Object.keys(item).sort()).toEqual([...CLAVES_ITEM].sort());
  for (const prohibida of [
    'id',
    'dni',
    'documento',
    'token',
    'tokenVerificacion',
    'datos',
    'datosPersonales',
    'tenantId',
    'userId',
  ]) {
    expect(item).not.toHaveProperty(prohibida);
  }
}

beforeAll(async () => {
  const prueba = await crearAppCredenciales();
  app = prueba.app;
  driver = prueba.driver;
  cerrar = prueba.cerrar;

  // Una credencial revocada no cuenta como vigente: PROF_A2 debe seguir
  // apareciendo en conCredencial=false y con los campos de credencial nulos.
  await driver.consultarComoAdministrador(
    `insert into ${SCHEMA_A}.credenciales(
       id, tenant_id, profesional_id, token_verificacion, revocada_en
     ) values ($1,$2,$3,$4,now())`,
    [
      '61000000-0000-4000-8000-000000000002',
      '10000000-0000-4000-8000-000000000001',
      PROF_A2,
      'r'.repeat(43),
    ],
  );
  // Tenant B con un legajo sin credencial: permite probar aislamiento en una
  // página sin URL de verificación (el tenant B del fixture no configuró la base).
  await driver.consultarComoAdministrador(
    `insert into ${SCHEMA_B}.profesionales(
       id, tenant_id, nombre_completo, matricula, estado_habilitacion, datos, nombre, apellido
     ) values ($1,$2,'Elena Muestra','MP-0102','habilitado','{}'::jsonb,'Elena','Muestra')`,
    [PROF_B2, '10000000-0000-4000-8000-000000000002'],
  );
});

afterAll(async () => {
  await cerrar();
});

describe('GET /v1/credenciales: listado paginado', () => {
  it('secretaria recibe todos los legajos con y sin credencial, con las claves exactas y no-store', async () => {
    const res = await request(app.getHttpServer())
      .get('/v1/credenciales')
      .set(como('secretaria'))
      .expect(200);

    expect(res.headers['cache-control']).toBe('no-store');
    expect(Object.keys(res.body).sort()).toEqual(['datos', 'siguienteCursor'].sort());
    expect(res.body.datos).toHaveLength(3);
    expect(res.body.siguienteCursor).toBeNull();
    expect(res.body.datos.map((x: { matricula: string }) => x.matricula)).toEqual([
      'MP-0001',
      'MP-0002',
      'MP-0003',
    ]);
    for (const item of res.body.datos) expectItemMinimo(item);

    const ana = res.body.datos.find((x: { profesionalId: string }) => x.profesionalId === PROF_A1);
    expect(ana).toMatchObject({
      nombreCompleto: 'Ana Ejemplo',
      matricula: 'MP-0001',
      fotoUrl: 'http://localhost:3000/fotos/ana-ejemplo.jpg',
      estadoHabilitacion: 'habilitado',
      urlVerificacion: `http://localhost:3000/verificar/${'a'.repeat(43)}`,
    });
    expect(Date.parse(ana.emitidaEn)).not.toBeNaN();

    const bruno = res.body.datos.find(
      (x: { profesionalId: string }) => x.profesionalId === PROF_A2,
    );
    expect(bruno).toMatchObject({
      nombreCompleto: 'Bruno Ficticio',
      matricula: 'MP-0002',
      estadoHabilitacion: 'pendiente',
      emitidaEn: null,
      urlVerificacion: null,
    });
  });

  it.each(['presidencia', 'secretaria', 'administrador-institucion'] as const)(
    '%s tiene acceso con la envoltura correcta',
    async (rol) => {
      const res = await request(app.getHttpServer())
        .get('/v1/credenciales')
        .set(como(rol))
        .expect(200);
      expect(Array.isArray(res.body.datos)).toBe(true);
      expect(res.body).toHaveProperty('siguienteCursor');
      for (const item of res.body.datos) expectItemMinimo(item);
    },
  );

  it('administrador-institucion pasa el permiso pero hoy la RLS devuelve la página vacía (pendiente migración)', async () => {
    // credencial.leer quedó concedido a administrador_institucion para la
    // galería. Las políticas tenant actuales de profesionales/credenciales no
    // incluyen ese rol, así que la RLS filtra todas las filas: la migración
    // correctiva es pedido al integrador y este caso deja visible el
    // comportamiento transitorio. Cuando la migración llegue, este test debe
    // pasar a esperar los mismos datos que secretaria.
    const res = await request(app.getHttpServer())
      .get('/v1/credenciales')
      .set(como('administrador-institucion'))
      .expect(200);
    expect(res.body.datos).toEqual([]);
  });

  it.each(['profesional', 'tesoreria', 'paciente'] as const)('%s recibe 403', async (rol) => {
    const res = await request(app.getHttpServer())
      .get('/v1/credenciales')
      .set(como(rol))
      .expect(403);
    expect(res.body.codigo).toBe('SIN_PERMISO');
  });

  it('sin autenticación recibe 401', async () => {
    await request(app.getHttpServer()).get('/v1/credenciales').expect(401);
  });

  it.each([
    ['ana', ['MP-0001']],
    ['MP-0002', ['MP-0002']],
    ['bruno', ['MP-0002']],
  ])('filtra q %s como prefijo sin distinguir mayúsculas', async (q, matriculas) => {
    const res = await request(app.getHttpServer())
      .get(`/v1/credenciales?q=${encodeURIComponent(q)}`)
      .set(como('secretaria'))
      .expect(200);
    expect(res.body.datos.map((x: { matricula: string }) => x.matricula)).toEqual(matriculas);
  });

  it('q no matchea el apellido suelto: mismo criterio que el listado de profesionales', async () => {
    // El prefijo corre solo sobre nombre_completo y matrícula. 'Ficticio' es
    // el apellido dentro de 'Bruno Ficticio', no su prefijo: no hay coincidencia.
    const res = await request(app.getHttpServer())
      .get('/v1/credenciales?q=ficticio')
      .set(como('secretaria'))
      .expect(200);
    expect(res.body.datos).toEqual([]);
  });

  it('conCredencial=true devuelve solo vigentes con fecha y URL de verificación', async () => {
    const res = await request(app.getHttpServer())
      .get('/v1/credenciales?conCredencial=true')
      .set(como('presidencia'))
      .expect(200);

    expect(res.body.datos.map((x: { matricula: string }) => x.matricula)).toEqual([
      'MP-0001',
      'MP-0003',
    ]);
    for (const item of res.body.datos) {
      expectItemMinimo(item);
      expect(item.emitidaEn).toEqual(expect.any(String));
      expect(item.urlVerificacion).toMatch(/^http:\/\/localhost:3000\/verificar\//);
    }
  });

  it('conCredencial=false devuelve solo legajos sin vigente y con campos de credencial nulos', async () => {
    const res = await request(app.getHttpServer())
      .get('/v1/credenciales?conCredencial=false')
      .set(como('secretaria'))
      .expect(200);

    expect(res.body.datos.map((x: { matricula: string }) => x.matricula)).toEqual(['MP-0002']);
    expect(res.body.datos[0]).toMatchObject({ emitidaEn: null, urlVerificacion: null });
  });

  it('una página con credencial vigente y base ausente responde 422 CONFIGURACION_INCOMPLETA', async () => {
    const res = await request(app.getHttpServer())
      .get('/v1/credenciales?conCredencial=true')
      .set(como('secretaria-b'))
      .expect(422);

    expect(res.body.codigo).toBe('CONFIGURACION_INCOMPLETA');
  });

  it('pagina por cursor opaco sin repetir ítems', async () => {
    const primera = await request(app.getHttpServer())
      .get('/v1/credenciales?limite=2')
      .set(como('secretaria'))
      .expect(200);
    expect(primera.body.datos.map((x: { matricula: string }) => x.matricula)).toEqual([
      'MP-0001',
      'MP-0002',
    ]);
    expect(typeof primera.body.siguienteCursor).toBe('string');

    const segunda = await request(app.getHttpServer())
      .get(`/v1/credenciales?limite=2&cursor=${encodeURIComponent(primera.body.siguienteCursor)}`)
      .set(como('secretaria'))
      .expect(200);
    expect(segunda.body.datos.map((x: { matricula: string }) => x.matricula)).toEqual(['MP-0003']);
    expect(segunda.body.siguienteCursor).toBeNull();

    const idsPrimera = new Set(
      primera.body.datos.map((x: { profesionalId: string }) => x.profesionalId),
    );
    for (const item of segunda.body.datos) expect(idsPrimera.has(item.profesionalId)).toBe(false);
  });

  it.each([
    ['conCredencial=si', '/v1/credenciales?conCredencial=si'],
    ['limite fuera de tope', '/v1/credenciales?limite=101'],
    ['q demasiado corta', '/v1/credenciales?q=a'],
    ['cursor inválido', '/v1/credenciales?cursor=no-es-un-cursor'],
  ])('%s responde 400', async (_rotulo, ruta) => {
    const res = await request(app.getHttpServer()).get(ruta).set(como('secretaria')).expect(400);
    expect(res.body.codigo).toBe('SOLICITUD_INVALIDA');
  });

  it('un tenant no ve los legajos ni las credenciales de otro tenant', async () => {
    const res = await request(app.getHttpServer())
      .get('/v1/credenciales?conCredencial=false')
      .set(como('secretaria-b'))
      .expect(200);

    expect(res.body.datos.map((x: { profesionalId: string }) => x.profesionalId)).toEqual([
      PROF_B2,
    ]);
    expect(res.body.datos.map((x: { profesionalId: string }) => x.profesionalId)).not.toContain(
      PROF_A1,
    );
    expect(res.body.datos.map((x: { profesionalId: string }) => x.profesionalId)).not.toContain(
      PROF_B1,
    );
    expect(JSON.stringify(res.body)).not.toContain('MP-0001');
    expect(JSON.stringify(res.body)).not.toContain('MP-0002');
    expect(JSON.stringify(res.body)).not.toContain('MP-0003');
  });
});
