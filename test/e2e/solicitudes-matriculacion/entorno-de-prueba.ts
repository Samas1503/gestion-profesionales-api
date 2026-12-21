// Límites altos para ejercitar el flujo completo; el 429 real tiene su suite aparte.
process.env.THROTTLE_FORMULARIO_POR_MINUTO = '100000';
process.env.THROTTLE_FORMULARIO_POR_DIA = '100000';
process.env.THROTTLE_GLOBAL_POR_MINUTO = '100000';
