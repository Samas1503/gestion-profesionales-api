import { Body, Controller, INestApplication, Post } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../../../src/app.module';
import { configureApp } from '../../../src/app.setup';
import { DB_DRIVER } from '../../../src/database/db-driver';
import { Idempotente } from '../../../src/common/decorators/idempotente.decorator';
import { Roles } from '../../../src/common/decorators/roles.decorator';
import { crearBaseDePrueba, tokenDev } from '../../helpers';
import { insertarDatosAuthCompletos } from './datos-auth-completos';
import { nombreSchemaTenant } from '../../../src/database/provisionamiento/schema-nombre';
import { TENANT_DEMO_ID, TENANT_DEMO_SLUG } from '../../../src/modules/auth/drivers/usuarios-dev';
import { PgliteDriver } from '../../../src/database/drivers/pglite.driver';

let contadorEjecuciones = 0;

@Controller({ path: 'prueba-idempotencia', version: '1' })
class PruebaIdempotenciaController {
  @Post()
  @Roles('secretaria')
  @Idempotente({ requerida: true })
  crear(@Body() cuerpo: { valor?: string }) {
    contadorEjecuciones += 1;
    return { contador: contadorEjecuciones, valor: cuerpo?.valor ?? null };
  }
}

const CLAVE = 'aaaaaaaa-1111-4111-8111-111111111111';
const OTRA_CLAVE = 'bbbbbbbb-2222-4222-8222-222222222222';

describe('idempotencia (RN-0.26)', () => {
  let app: INestApplication;
  let driver: PgliteDriver;
  let cerrarBase: () => Promise<void>;

  beforeAll(async () => {
    const base = await crearBaseDePrueba();
    driver = base.driver;
    cerrarBase = base.cerrar;
    await insertarDatosAuthCompletos(driver);
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
      controllers: [PruebaIdempotenciaController],
    })
      .overrideProvider(DB_DRIVER)
      .useValue(driver)
      .compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
    await cerrarBase();
  });

  function autenticado(peticion: request.Test): request.Test {
    return peticion
      .set('Authorization', `Bearer ${tokenDev('secretaria')}`)
      .set('X-Tenant-Slug', 'colegio-podologos-jujuy');
  }

  it('misma clave y mismo cuerpo devuelve la respuesta guardada sin recalcular', async () => {
    const primera = await autenticado(request(app.getHttpServer()).post('/v1/prueba-idempotencia'))
      .set('Idempotency-Key', CLAVE)
      .send({ valor: 'alpha' })
      .expect(201);
    const antes = contadorEjecuciones;
    const segunda = await autenticado(request(app.getHttpServer()).post('/v1/prueba-idempotencia'))
      .set('Idempotency-Key', CLAVE)
      .send({ valor: 'alpha' });
    expect(segunda.status).toBe(primera.status);
    expect(segunda.body).toEqual(primera.body);
    expect(contadorEjecuciones).toBe(antes);
  });

  it('misma clave con cuerpo distinto responde 409 IDEMPOTENCIA_CONFLICTO', async () => {
    const res = await autenticado(request(app.getHttpServer()).post('/v1/prueba-idempotencia'))
      .set('Idempotency-Key', CLAVE)
      .send({ valor: 'distinto' })
      .expect(409);
    expect(res.body.codigo).toBe('IDEMPOTENCIA_CONFLICTO');
    expect(res.headers['content-type']).toContain('application/problem+json');
  });

  it('sin Idempotency-Key en endpoint que la exige responde 428', async () => {
    const res = await autenticado(request(app.getHttpServer()).post('/v1/prueba-idempotencia'))
      .send({ valor: 'alpha' })
      .expect(428);
    expect(res.body.codigo).toBe('IDEMPOTENCIA_REQUERIDA');
  });

  it('una clave vencida se recalcula y devuelve respuesta nueva', async () => {
    const primera = await autenticado(request(app.getHttpServer()).post('/v1/prueba-idempotencia'))
      .set('Idempotency-Key', OTRA_CLAVE)
      .send({ valor: 'beta' })
      .expect(201);
    // ADR 0020: idempotencia vive en el schema del tenant que resolvió el
    // request (secretaria → TENANT_DEMO_ID), no más en public.
    await driver.ejecutarComoAdministrador(
      `update "${nombreSchemaTenant(TENANT_DEMO_ID, TENANT_DEMO_SLUG)}".idempotencia
       set expira_en = now() - interval '1 hour' where clave = '${OTRA_CLAVE}'`,
    );
    const segunda = await autenticado(request(app.getHttpServer()).post('/v1/prueba-idempotencia'))
      .set('Idempotency-Key', OTRA_CLAVE)
      .send({ valor: 'beta' })
      .expect(201);
    expect(segunda.body.contador).toBeGreaterThan(primera.body.contador);
  });
});
