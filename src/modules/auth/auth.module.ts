import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { AUTH_DRIVER } from './drivers/auth-driver';
import { DevAuthDriver } from './drivers/dev-auth.driver';
import { SupabaseAuthDriver } from './drivers/supabase-auth.driver';
import { Configuracion } from '../../config/configuracion';
@Module({
  controllers: [AuthController],
  providers: [
    AuthService,
    {
      provide: AUTH_DRIVER,
      useFactory: (config: ConfigService) => {
        const c = config.get<Configuracion>('configuracion') as Configuracion;
        return c.authDriver === 'dev'
          ? new DevAuthDriver(c.devAuthSecret as string, c.nodeEnv)
          : new SupabaseAuthDriver();
      },
      inject: [ConfigService],
    },
  ],
  exports: [AUTH_DRIVER],
})
export class AuthModule {}
