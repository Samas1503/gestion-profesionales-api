// Se importa primero en throttler-ip.e2e-spec.ts: ConfigModule valida la configuración
// al importarse AppModule, así que el env tiene que estar fijado antes de ese import.
process.env.THROTTLE_PUBLICO_POR_MINUTO = '2';
process.env.TRUST_PROXY = '0';
