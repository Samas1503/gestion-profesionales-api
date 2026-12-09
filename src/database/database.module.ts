import { Global, Module, OnApplicationShutdown, OnModuleInit, Inject } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DB_DRIVER, DbDriver } from './db-driver';
import { PgliteDriver } from './drivers/pglite.driver';
import { NeonDriver } from './drivers/neon.driver';
import { SupabaseDriver } from './drivers/supabase.driver';
import { TransactionRunner } from './transaction-runner';
import { Configuracion } from '../config/configuracion';
import { verificarRolSeguro } from './verificacion-rol';

@Global()
@Module({
  providers: [
    {
      provide: DB_DRIVER,
      useFactory: (config: ConfigService): DbDriver => {
        const c = config.get<Configuracion>('configuracion') as Configuracion;
        if (c.dbDriver === 'pglite') return new PgliteDriver(c.pgliteDataDir);
        if (c.dbDriver === 'neon') return new NeonDriver();
        return new SupabaseDriver();
      },
      inject: [ConfigService],
    },
    TransactionRunner,
  ],
  exports: [DB_DRIVER, TransactionRunner],
})
export class DatabaseModule implements OnModuleInit, OnApplicationShutdown {
  constructor(@Inject(DB_DRIVER) private readonly driver: DbDriver) {}
  async onModuleInit() {
    await this.driver.iniciar();
    await verificarRolSeguro(this.driver);
  }
  async onApplicationShutdown() {
    await this.driver.cerrar();
  }
}
