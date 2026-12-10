import { Global, Module, OnApplicationShutdown, OnModuleInit, Inject } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DB_DRIVER, DbDriver } from './db-driver';
import { crearDriverBase } from './crear-driver';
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
        return crearDriverBase(c);
      },
      inject: [ConfigService],
    },
    TransactionRunner,
  ],
  exports: [DB_DRIVER, TransactionRunner],
})
export class DatabaseModule implements OnModuleInit, OnApplicationShutdown {
  constructor(
    @Inject(DB_DRIVER) private readonly driver: DbDriver,
    private readonly config: ConfigService,
  ) {}
  async onModuleInit() {
    await this.driver.iniciar();
    const c = this.config.get<Configuracion>('configuracion') as Configuracion;
    await verificarRolSeguro(this.driver, c.nodeEnv === 'production');
  }
  async onApplicationShutdown() {
    await this.driver.cerrar();
  }
}
