// Debe importarse antes de AppModule para que ConfigModule valide estos cupos.
process.env.THROTTLE_FORMULARIO_POR_MINUTO = '2';
process.env.THROTTLE_FORMULARIO_POR_DIA = '3';
process.env.THROTTLE_GLOBAL_POR_MINUTO = '100000';
