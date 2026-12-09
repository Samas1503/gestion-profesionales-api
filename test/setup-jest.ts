process.env.NODE_ENV ??= 'test';
process.env.DB_DRIVER ??= 'pglite';
process.env.PGLITE_DATA_DIR ??= 'memory://';
process.env.AUTH_DRIVER ??= 'dev';
process.env.DEV_AUTH_SECRET ??= 'secreto-de-prueba-con-al-menos-32-caracteres';
process.env.CURSOR_SECRET ??= 'secreto-de-prueba-con-al-menos-32-caracteres';
