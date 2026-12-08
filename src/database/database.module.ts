import { Module } from '@nestjs/common';

/**
 * Punto de entrada del acceso a Postgres.
 * TODO: abrir un pool con el rol app_user (sin BYPASSRLS) y, en cada
 * transacción, fijar app.current_tenant_id con set_config a partir del
 * contexto ya autenticado. No conectar con service_role.
 */
@Module({})
export class DatabaseModule {}
