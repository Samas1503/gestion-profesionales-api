// Se importa primero en pipeline.e2e-spec.ts: ConfigModule valida la configuración
// al importarse AppModule, así que el env tiene que estar fijado antes de ese import.
process.env.BODY_LIMIT = '1kb';
