import { randomBytes } from 'node:crypto';
import { Configuracion } from './configuracion';

function error(mensaje: string): never {
  throw new Error(`Configuración inválida: ${mensaje}`);
}
function texto(env: Record<string, unknown>, clave: string, defecto = ''): string {
  const valor = env[clave];
  return typeof valor === 'string' && valor !== '' ? valor : defecto;
}
function numero(env: Record<string, unknown>, clave: string, defecto: number): number {
  const crudo = texto(env, clave);
  if (!crudo) return defecto;
  const valor = Number(crudo);
  if (!Number.isFinite(valor)) error(`${clave} debe ser numérica`);
  return valor;
}
function bool(env: Record<string, unknown>, clave: string, defecto: boolean): boolean {
  const crudo = texto(env, clave);
  if (!crudo) return defecto;
  if (crudo === 'true') return true;
  if (crudo === 'false') return false;
  error(`${clave} debe ser true o false`);
}

export function validarConfiguracion(env: Record<string, unknown>): Configuracion {
  const nodeEnv = texto(env, 'NODE_ENV', 'development');
  if (!['development', 'test', 'production'].includes(nodeEnv)) error('NODE_ENV inválido');
  const dbDriver = texto(env, 'DB_DRIVER', 'pglite');
  if (!['pglite', 'neon', 'supabase'].includes(dbDriver)) error('DB_DRIVER inválido');
  const authDriver = texto(env, 'AUTH_DRIVER', 'dev');
  if (!['dev', 'supabase'].includes(authDriver)) error('AUTH_DRIVER inválido');
  const devAuthSecret = texto(env, 'DEV_AUTH_SECRET') || undefined;
  if (authDriver === 'dev' && (!devAuthSecret || devAuthSecret.length < 32)) {
    error('DEV_AUTH_SECRET es obligatoria con AUTH_DRIVER=dev y debe tener al menos 32 caracteres');
  }
  let cursorSecret = texto(env, 'CURSOR_SECRET');
  if (!cursorSecret && nodeEnv !== 'production') cursorSecret = randomBytes(32).toString('base64');
  if (!cursorSecret || (nodeEnv === 'production' && cursorSecret.length < 32)) {
    error('CURSOR_SECRET inválida');
  }
  const corsOrigins = texto(env, 'CORS_ORIGINS', 'http://localhost:3000')
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);
  return {
    nodeEnv: nodeEnv as Configuracion['nodeEnv'],
    port: numero(env, 'PORT', 3001),
    logLevel: texto(env, 'LOG_LEVEL', 'info'),
    dbDriver: dbDriver as Configuracion['dbDriver'],
    pgliteDataDir: texto(env, 'PGLITE_DATA_DIR', '.data/pglite'),
    databaseUrl: texto(env, 'DATABASE_URL') || undefined,
    databaseUrlUnpooled:
      texto(env, 'DATABASE_URL_UNPOOLED') || texto(env, 'DATABASE_MIGRATION_URL') || undefined,
    authDriver: authDriver as Configuracion['authDriver'],
    devAuthSecret,
    supabaseUrl: texto(env, 'SUPABASE_URL') || undefined,
    corsOrigins,
    trustProxy: texto(env, 'TRUST_PROXY', '0'),
    bodyLimit: texto(env, 'BODY_LIMIT', '100kb'),
    cursorSecret,
    apiDocsEnabled: bool(env, 'API_DOCS_ENABLED', true),
    apiDocsUser: texto(env, 'API_DOCS_USER') || undefined,
    apiDocsPassword: texto(env, 'API_DOCS_PASSWORD') || undefined,
    throttleGlobalPorMinuto: numero(env, 'THROTTLE_GLOBAL_POR_MINUTO', 120),
    throttleAuthPorMinuto: numero(env, 'THROTTLE_AUTH_POR_MINUTO', 30),
    throttlePublicoPorMinuto: numero(env, 'THROTTLE_PUBLICO_POR_MINUTO', 60),
    throttleVerificacionPorMinuto: numero(env, 'THROTTLE_VERIFICACION_POR_MINUTO', 20),
    throttleVerificacionPorDia: numero(env, 'THROTTLE_VERIFICACION_POR_DIA', 300),
  };
}
