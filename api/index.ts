import { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ExpressAdapter } from '@nestjs/platform-express';
import express, { Express } from 'express';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';

/**
 * Entrada serverless (Vercel): la instancia de NestJS se crea una sola vez por
 * contenedor cálido y se reutiliza entre invocaciones. El resto de la aplicación
 * no cambia — mismos guards, pipes, versioning y documentación que `main.ts`.
 *
 * Dos diferencias inherentes al modelo serverless, documentadas en el cerebro:
 * los workers no pueden correr por intervalo (los dispara `POST
 * /v1/interno/worker-tick` vía cron externo) y las conexiones SSE se cortan al
 * vencer el tiempo máximo de la función (el cliente EventSource reconecta solo).
 */

const servidor: Express = express();

let promesaApp: Promise<INestApplication> | undefined;

function obtenerApp(): Promise<INestApplication> {
  if (!promesaApp) {
    // rawBody: el webhook de WhatsApp valida X-Hub-Signature-256 sobre el cuerpo crudo (RN-2.16).
    promesaApp = NestFactory.create(AppModule, new ExpressAdapter(servidor), {
      rawBody: true,
    })
      .then(async (app) => {
        configureApp(app);
        await app.init();
        return app;
      })
      .catch((error: unknown) => {
        // Si el arranque falló, la próxima invocación reintenta desde cero:
        // cachear una promesa rechazada dejaría la función caída para siempre.
        promesaApp = undefined;
        throw error;
      });
  }
  return promesaApp;
}

export default async function handler(req: express.Request, res: express.Response): Promise<void> {
  await obtenerApp();
  servidor(req, res);
}
