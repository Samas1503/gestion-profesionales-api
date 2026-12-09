import { randomBytes } from 'node:crypto';

process.env.NODE_ENV ??= 'test';
process.env.DB_DRIVER ??= 'pglite';
process.env.PGLITE_DATA_DIR ??= 'memory://';
process.env.AUTH_DRIVER ??= 'dev';
process.env.DEV_AUTH_SECRET ??= randomBytes(32).toString('base64url');
process.env.CURSOR_SECRET ??= randomBytes(32).toString('base64url');
