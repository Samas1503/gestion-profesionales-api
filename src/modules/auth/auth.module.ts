import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthController } from './controllers/auth.controller';
import { DevAuthController } from './controllers/dev-auth.controller';
import { AccesoController } from './controllers/acceso.controller';
import { AuthService } from './services/auth.service';
import { DevSesionService } from './services/dev-sesion.service';
import { IngresoService } from './services/ingreso.service';
import { ContrasenaService } from './services/contrasena.service';
import { AUTH_DRIVER } from './drivers/auth-driver';
import { DevAuthDriver } from './drivers/dev-auth.driver';
import { SupabaseAuthDriver } from './drivers/supabase-auth.driver';
import { PropioAuthDriver } from './drivers/propio-auth.driver';
import { Configuracion } from '../../config/configuracion';

// Nota: `DevAuthController` queda registrado siempre porque Nest no permite
// condicionar controllers por config en runtime; con `AUTH_DRIVER` distinto de
// `dev` el service responde 404 y la ruta se comporta como inexistente (D7).
// Global: el `AUTH_DRIVER` lo necesitan el guard de autenticación y cualquier
// módulo que verifique identidad sin importar AuthModule explícitamente.
@Global()
@Module({
  controllers: [AuthController, DevAuthController, AccesoController],
  providers: [
    AuthService,
    DevSesionService,
    IngresoService,
    ContrasenaService,
    {
      provide: AUTH_DRIVER,
      useFactory: (config: ConfigService) => {
        const c = config.get<Configuracion>('configuracion') as Configuracion;
        if (c.authDriver === 'dev') return new DevAuthDriver(c.devAuthSecret as string, c.nodeEnv);
        if (c.authDriver === 'propio') return new PropioAuthDriver(c.authJwtSecret as string);
        return new SupabaseAuthDriver();
      },
      inject: [ConfigService],
    },
  ],
  exports: [AUTH_DRIVER],
})
export class AuthModule {}
