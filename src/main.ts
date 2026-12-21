import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { AppModule } from './app.module';
import { Configuracion } from './config/configuracion';
import { configureApp } from './app.setup';

async function bootstrap(): Promise<void> {
  // rawBody: el webhook de WhatsApp valida X-Hub-Signature-256 sobre el cuerpo crudo (RN-2.16).
  const app = await NestFactory.create(AppModule, { rawBody: true });
  configureApp(app);
  const config = app.get(ConfigService);
  const configuracion = config.get<Configuracion>('configuracion') as Configuracion;
  const port = configuracion.port;
  await app.listen(port);
}

bootstrap().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
