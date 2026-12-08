import { INestApplication, VersioningType } from '@nestjs/common';

export function configureApp(app: INestApplication): void {
  app.enableVersioning({
    type: VersioningType.URI,
    defaultVersion: '1',
  });
  app.enableShutdownHooks();
}
