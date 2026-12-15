// Límites altos para las suites de profesionales que ejercitan muchas rutas autenticadas.
process.env.THROTTLE_GLOBAL_POR_MINUTO = '100000';
process.env.THROTTLE_AUTH_POR_MINUTO = '100000';
process.env.THROTTLE_PUBLICO_POR_MINUTO = '100000';
