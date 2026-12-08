import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';

describe('API', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /health', async () => {
    await request(app.getHttpServer()).get('/health').expect(200).expect({
      status: 'ok',
      service: 'gestion-profesionales-api',
    });
  });

  it('GET /v1/profesionales todavía no está implementado', async () => {
    await request(app.getHttpServer()).get('/v1/profesionales').expect(501);
  });

  it('GET /v1/verificacion/:token todavía no está implementado', async () => {
    await request(app.getHttpServer()).get('/v1/verificacion/token-de-prueba').expect(501);
  });
});
