import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PgliteDriver } from '../../../src/database/drivers/pglite.driver';
import { tokenDev } from '../../helpers';
import { crearAppDocumentos, SCHEMA_A, TIPO_IDENTIDAD, TIPO_TITULO } from './helpers-documentos';
import { TENANT_DEMO_ID } from '../../../src/modules/auth/drivers/usuarios-dev';

type Clave = Parameters<typeof tokenDev>[0];

function como(clave: Clave) {
  return { Authorization: `Bearer ${tokenDev(clave)}` };
}

let app: INestApplication;
let cerrar: () => Promise<void>;
let driver: PgliteDriver;

beforeAll(async () => {
  const prueba = await crearAppDocumentos();
  app = prueba.app;
  cerrar = prueba.cerrar;
  driver = prueba.driver;
});

afterAll(async () => {
  await cerrar();
});

describe('HU-1.4: tipos de documento', () => {
  it('secretaría crea un tipo y recibe 201 TipoDocumento', async () => {
    const res = await request(app.getHttpServer())
      .post('/v1/tipos-documento')
      .set(como('secretaria'))
      .send({ codigo: 'constancia_cuit', nombre: 'Constancia de CUIT', obligatorio: false })
      .expect(201);
    expect(res.body).toMatchObject({
      codigo: 'constancia_cuit',
      nombre: 'Constancia de CUIT',
      obligatorio: false,
    });
    expect(typeof res.body.id).toBe('string');
    expect(res.headers.location).toBe(`/v1/tipos-documento/${res.body.id}`);
  });

  it('repetir el mismo codigo en el tenant responde 409 CODIGO_DUPLICADO', async () => {
    const res = await request(app.getHttpServer())
      .post('/v1/tipos-documento')
      .set(como('secretaria'))
      .send({ codigo: 'titulo', nombre: 'Otro nombre válido', obligatorio: true })
      .expect(409);
    expect(res.body.codigo).toBe('CODIGO_DUPLICADO');
  });

  it('el listado devuelve los tipos del tenant ordenados por código', async () => {
    const res = await request(app.getHttpServer())
      .get('/v1/tipos-documento')
      .set(como('tesoreria'))
      .expect(200);
    expect(res.headers['cache-control']).toContain('no-store');
    const codigos = res.body.datos.map((t: { codigo: string }) => t.codigo);
    expect(codigos).toEqual([...codigos].sort());
    expect(codigos).toEqual(expect.arrayContaining(['titulo', 'documento_identidad']));
    for (const tipo of res.body.datos) {
      expect(Object.keys(tipo).sort()).toEqual(['codigo', 'id', 'nombre', 'obligatorio'].sort());
    }
  });

  it('el profesional lee el catálogo vigente y no ve tipos eliminados lógicamente', async () => {
    const tipoEliminado = '41000000-0000-4000-8000-000000000099';
    await driver.consultarComoAdministrador(
      `insert into ${SCHEMA_A}.tipos_documento(id, tenant_id, codigo, nombre, obligatorio)
       values ($1, $2, 'tipo_eliminado_test', 'Tipo eliminado de prueba', false)`,
      [tipoEliminado, TENANT_DEMO_ID],
    );
    await driver.consultarComoAdministrador(
      `update ${SCHEMA_A}.tipos_documento
       set eliminado_en = now()
       where tenant_id = $1 and id = $2`,
      [TENANT_DEMO_ID, tipoEliminado],
    );

    const res = await request(app.getHttpServer())
      .get('/v1/tipos-documento')
      .set(como('profesional'))
      .expect(200);
    const codigos = res.body.datos.map((t: { codigo: string }) => t.codigo);
    expect(codigos).toEqual(expect.arrayContaining(['titulo', 'documento_identidad']));
    expect(codigos).not.toContain('tipo_eliminado_test');
  });

  it('presidencia edita nombre y obligatorio con PATCH', async () => {
    const res = await request(app.getHttpServer())
      .patch(`/v1/tipos-documento/${TIPO_IDENTIDAD}`)
      .set(como('presidencia'))
      .send({ nombre: 'Documento de identidad vigente', obligatorio: true })
      .expect(200);
    expect(res.body.nombre).toBe('Documento de identidad vigente');
  });

  it('PATCH sin ningún campo responde 400', async () => {
    await request(app.getHttpServer())
      .patch(`/v1/tipos-documento/${TIPO_IDENTIDAD}`)
      .set(como('presidencia'))
      .send({})
      .expect(400);
  });

  it('PATCH a un id inexistente responde 404', async () => {
    await request(app.getHttpServer())
      .patch('/v1/tipos-documento/41000000-0000-4000-8000-00000000ffff')
      .set(como('presidencia'))
      .send({ nombre: 'Nombre válido' })
      .expect(404);
  });

  it('PATCH con codigo repetido responde 409 CODIGO_DUPLICADO', async () => {
    const res = await request(app.getHttpServer())
      .patch(`/v1/tipos-documento/${TIPO_TITULO}`)
      .set(como('secretaria'))
      .send({ codigo: 'documento_identidad' })
      .expect(409);
    expect(res.body.codigo).toBe('CODIGO_DUPLICADO');
  });

  it('codigo vacío o nombre corto responden 400', async () => {
    await request(app.getHttpServer())
      .post('/v1/tipos-documento')
      .set(como('secretaria'))
      .send({ codigo: '', nombre: 'Válido', obligatorio: true })
      .expect(400);
    await request(app.getHttpServer())
      .post('/v1/tipos-documento')
      .set(como('secretaria'))
      .send({ codigo: 'valido', nombre: 'x', obligatorio: true })
      .expect(400);
  });

  it('el alta y la edición dejan filas de auditoría de dominio', async () => {
    const creado = await request(app.getHttpServer())
      .post('/v1/tipos-documento')
      .set(como('secretaria'))
      .send({
        codigo: 'matricula_afiliacion',
        nombre: 'Constancia de matrícula',
        obligatorio: true,
      })
      .expect(201);
    await request(app.getHttpServer())
      .patch(`/v1/tipos-documento/${creado.body.id}`)
      .set(como('secretaria'))
      .send({ obligatorio: false })
      .expect(200);

    const filas = await driver.consultarComoAdministrador<{
      accion: string;
      diff: Record<string, unknown> | null;
    }>(
      `select accion, diff from ${SCHEMA_A}.auditoria
       where origen = 'dominio' and recurso_tipo = 'tipo_documento' and recurso_id = $1
       order by ocurrido_en`,
      [creado.body.id],
    );
    expect(filas.map((f) => f.accion)).toEqual([
      'tipo_documento.crear',
      'tipo_documento.actualizar',
    ]);
    const diffEdicion = filas[1].diff as Record<string, { antes: unknown; despues: unknown }>;
    expect(diffEdicion.obligatorio).toEqual({ antes: true, despues: false });
  });
});
