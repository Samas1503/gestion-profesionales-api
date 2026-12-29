import { randomBytes } from 'node:crypto';
import { Configuracion, ConfiguracionOperacion } from './configuracion';
import { esHostPoolerSupabase } from './supabase-pooler';

function error(mensaje: string): never {
  // Los mensajes nombran la variable pero nunca muestran el valor recibido.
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

const CIDR_IPV4 = /^(\d{1,3}\.){3}\d{1,3}(\/\d{1,2})?$/;
const CIDR_IPV6 = /^[0-9a-fA-F:]+(\/\d{1,3})?$/;

/** RN-0.23: entero ≥ 0 o lista de CIDR separada por comas. Rechaza true, *, negativos y vacío. */
export function esTrustProxyValido(valor: string): boolean {
  if (!valor) return false;
  if (/^\d+$/.test(valor)) return true;
  const entradas = valor.split(',').map((x) => x.trim());
  return entradas.every((x) => CIDR_IPV4.test(x) || (x.includes(':') && CIDR_IPV6.test(x)));
}

function validarUrlR2Endpoint(valor: string, produccion: boolean): void {
  let url: URL;
  try {
    url = new URL(valor);
  } catch {
    error('R2_ENDPOINT debe ser una URL válida');
  }
  if (!['http:', 'https:'].includes(url.protocol)) {
    error('R2_ENDPOINT debe usar protocolo http o https');
  }
  if (url.username || url.password) {
    error('R2_ENDPOINT no debe incluir credenciales');
  }
  if (produccion && url.protocol !== 'https:') {
    error('R2_ENDPOINT debe usar https en producción');
  }
}

/**
 * En los hosts del pooler de Supabase channel_binding=require no existe (Supavisor
 * no ofrece SCRAM-SHA-256-PLUS): la excepción se permite únicamente con
 * sslmode=verify-full, porque el driver aplica ahí la CA pública de Supabase
 * pineada con verificación de hostname (ver supabase-pooler.ts). Para no abrir
 * desvíos, la URL no admite ningún otro parámetro en esos hosts — ni host/hostaddr
 * que redirijan la conexión, ni ssl/uselibpqcompat/sslrootcert que debiliten o
 * reemplinen la validación, ni parámetros duplicados o sin efecto.
 */
function validarUrlPoolerSupabase(clave: string, url: URL): void {
  const sslmode = (url.searchParams.get('sslmode') ?? '').toLowerCase();
  if (sslmode !== 'verify-full') {
    error(`${clave} debe usar sslmode=verify-full en el pooler de Supabase`);
  }
  const parametros = [...url.searchParams.keys()];
  if (new Set(parametros).size !== parametros.length) {
    error(`${clave} no admite parámetros duplicados`);
  }
  if (parametros.some((parametro) => parametro !== 'sslmode')) {
    error(
      `${clave} no admite otros parámetros que sslmode en el pooler de Supabase: la CA la aplica el driver`,
    );
  }
}

function validarUrlPostgres(clave: string, valor: string, produccion: boolean): void {
  let url: URL;
  try {
    url = new URL(valor);
  } catch {
    error(`${clave} debe ser una URL de Postgres válida`);
  }
  if (!['postgres:', 'postgresql:'].includes(url.protocol)) {
    error(`${clave} debe usar protocolo postgres o postgresql`);
  }
  const sslmode = (url.searchParams.get('sslmode') ?? '').toLowerCase();
  if (!['require', 'verify-full'].includes(sslmode)) {
    error(`${clave} debe usar sslmode=require o sslmode=verify-full`);
  }
  if (esHostPoolerSupabase(url.hostname)) {
    validarUrlPoolerSupabase(clave, url);
    return;
  }
  if (produccion && url.searchParams.get('channel_binding') !== 'require') {
    error(`${clave} debe usar channel_binding=require en producción`);
  }
}

export function validarConfiguracion(env: Record<string, unknown>): Configuracion {
  const nodeEnv = texto(env, 'NODE_ENV', 'development');
  if (!['development', 'test', 'production'].includes(nodeEnv)) error('NODE_ENV inválido');
  const produccion = nodeEnv === 'production';
  const dbDriver = texto(env, 'DB_DRIVER', 'pglite');
  if (!['pglite', 'neon'].includes(dbDriver)) error('DB_DRIVER inválido');
  if (produccion && dbDriver === 'pglite') {
    error('DB_DRIVER no admite el valor de desarrollo en producción');
  }
  const authDriver = texto(env, 'AUTH_DRIVER', 'dev');
  if (!['dev', 'supabase', 'propio'].includes(authDriver)) error('AUTH_DRIVER inválido');
  if (produccion && authDriver === 'dev') {
    error('AUTH_DRIVER no admite el valor de desarrollo en producción');
  }
  const devAuthSecret = texto(env, 'DEV_AUTH_SECRET') || undefined;
  if (authDriver === 'dev' && (!devAuthSecret || devAuthSecret.length < 32)) {
    error('DEV_AUTH_SECRET es obligatoria con AUTH_DRIVER=dev y debe tener al menos 32 caracteres');
  }
  const supabaseUrl = texto(env, 'SUPABASE_URL') || undefined;
  const authJwtSecret = texto(env, 'AUTH_JWT_SECRET') || undefined;
  if (authDriver === 'propio' && (!authJwtSecret || authJwtSecret.length < 32)) {
    error(
      'AUTH_JWT_SECRET es obligatoria con AUTH_DRIVER=propio y debe tener al menos 32 caracteres',
    );
  }
  if (authDriver === 'supabase') {
    if (!supabaseUrl) error('SUPABASE_URL es obligatoria con AUTH_DRIVER=supabase');
    else if (!supabaseUrl.startsWith('https://')) error('SUPABASE_URL debe usar https');
  }
  const databaseUrl = texto(env, 'DATABASE_URL') || undefined;
  if (dbDriver === 'neon') {
    if (!databaseUrl) error('DATABASE_URL es obligatoria con DB_DRIVER=neon');
    else validarUrlPostgres('DATABASE_URL', databaseUrl, produccion);
  }
  const dbPoolMax = numero(env, 'DB_POOL_MAX', 10);
  if (!Number.isInteger(dbPoolMax) || dbPoolMax < 1) {
    error('DB_POOL_MAX debe ser un entero mayor o igual a 1');
  }

  let cursorSecret = texto(env, 'CURSOR_SECRET');
  if (!cursorSecret && !produccion) cursorSecret = randomBytes(32).toString('base64');
  if (!cursorSecret || (produccion && cursorSecret.length < 32)) {
    error('CURSOR_SECRET es obligatoria en producción y debe tener al menos 32 caracteres');
  }
  const corsOriginsCrudo = texto(env, 'CORS_ORIGINS', produccion ? '' : 'http://localhost:3000');
  const corsOrigins = corsOriginsCrudo
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);
  if (corsOrigins.includes('*')) error('CORS_ORIGINS no admite comodines, usa orígenes exactos');
  if (produccion && corsOrigins.length === 0) error('CORS_ORIGINS es obligatoria en producción');

  const trustProxyCrudo = env['TRUST_PROXY'];
  if (produccion && (typeof trustProxyCrudo !== 'string' || trustProxyCrudo.trim() === '')) {
    error('TRUST_PROXY es obligatoria en producción, sin valor por defecto');
  }
  const trustProxy = texto(env, 'TRUST_PROXY', '0');
  if (!esTrustProxyValido(trustProxy)) {
    error('TRUST_PROXY debe ser un entero mayor o igual a 0 o una lista de CIDR');
  }

  const apiDocsEnabled = bool(env, 'API_DOCS_ENABLED', !produccion);
  const apiDocsUser = texto(env, 'API_DOCS_USER') || undefined;
  const apiDocsPassword = texto(env, 'API_DOCS_PASSWORD') || undefined;
  if (produccion && apiDocsEnabled && (!apiDocsUser || !apiDocsPassword)) {
    error('API_DOCS_ENABLED=true en producción exige API_DOCS_USER y API_DOCS_PASSWORD');
  }

  const uploadsMaxBytes = numero(env, 'UPLOADS_MAX_BYTES', 10 * 1024 * 1024);
  if (!Number.isInteger(uploadsMaxBytes) || uploadsMaxBytes < 65536 || uploadsMaxBytes > 52428800) {
    error('UPLOADS_MAX_BYTES debe ser un entero entre 65536 y 52428800');
  }

  const storageDriver = texto(env, 'STORAGE_DRIVER', 'local');
  if (!['local', 'r2'].includes(storageDriver)) error('STORAGE_DRIVER inválido');
  if (produccion && storageDriver === 'local') {
    error('STORAGE_DRIVER no admite el valor local en producción');
  }
  const r2AccountId = texto(env, 'R2_ACCOUNT_ID') || undefined;
  const r2Endpoint = texto(env, 'R2_ENDPOINT') || undefined;
  const r2AccessKeyId = texto(env, 'R2_ACCESS_KEY_ID') || undefined;
  const r2SecretAccessKey = texto(env, 'R2_SECRET_ACCESS_KEY') || undefined;
  const r2Bucket = texto(env, 'R2_BUCKET') || undefined;
  if (storageDriver === 'r2') {
    const faltantes: string[] = [];
    if (!r2AccountId && !r2Endpoint) faltantes.push('R2_ACCOUNT_ID o R2_ENDPOINT');
    if (!r2AccessKeyId) faltantes.push('R2_ACCESS_KEY_ID');
    if (!r2SecretAccessKey) faltantes.push('R2_SECRET_ACCESS_KEY');
    if (!r2Bucket) faltantes.push('R2_BUCKET');
    if (faltantes.length) {
      error(`con STORAGE_DRIVER=r2 faltan ${faltantes.join(', ')}`);
    }
    if (r2Endpoint) validarUrlR2Endpoint(r2Endpoint, produccion);
  }

  const auditoriaRetencionDias = numero(env, 'AUDITORIA_RETENCION_DIAS', 3650);
  if (!Number.isInteger(auditoriaRetencionDias) || auditoriaRetencionDias < 3650) {
    error('AUDITORIA_RETENCION_DIAS debe ser un entero mayor o igual a 3650');
  }

  // Meta Cloud API (etapa 2): todo o nada. Sin las cuatro variables el proveedor
  // queda en modo simulado (registra el envío, no llama a Meta); una configuración
  // parcial es un error porque deja el webhook sin firma o el envío sin credencial.
  const metaWhatsappToken = texto(env, 'META_WHATSAPP_TOKEN') || undefined;
  const metaWhatsappPhoneNumberId = texto(env, 'META_WHATSAPP_PHONE_NUMBER_ID') || undefined;
  const metaWhatsappVerifyToken = texto(env, 'META_WHATSAPP_VERIFY_TOKEN') || undefined;
  const metaWhatsappAppSecret = texto(env, 'META_WHATSAPP_APP_SECRET') || undefined;
  const metaParcial = [
    metaWhatsappToken,
    metaWhatsappPhoneNumberId,
    metaWhatsappVerifyToken,
    metaWhatsappAppSecret,
  ].some((x) => x !== undefined);
  const metaCompleta = [
    metaWhatsappToken,
    metaWhatsappPhoneNumberId,
    metaWhatsappVerifyToken,
    metaWhatsappAppSecret,
  ].every((x) => x !== undefined && x !== '');
  if (metaParcial && !metaCompleta) {
    error(
      'META_WHATSAPP_TOKEN, META_WHATSAPP_PHONE_NUMBER_ID, META_WHATSAPP_VERIFY_TOKEN y META_WHATSAPP_APP_SECRET se configuran juntas o no se configura ninguna',
    );
  }

  const notificacionesIntervaloMs = numero(env, 'NOTIFICACIONES_INTERVALO_MS', 30000);
  if (!Number.isInteger(notificacionesIntervaloMs) || notificacionesIntervaloMs < 1000) {
    error('NOTIFICACIONES_INTERVALO_MS debe ser un entero mayor o igual a 1000');
  }

  // Token del portal del paciente (etapa 2): firma HMAC de los tokens de 30 minutos.
  // En desarrollo/test se genera uno aleatorio por proceso, como CURSOR_SECRET.
  let portalTokenSecret = texto(env, 'PORTAL_TOKEN_SECRET');
  if (!portalTokenSecret && !produccion) portalTokenSecret = randomBytes(32).toString('base64');
  if (!portalTokenSecret || (produccion && portalTokenSecret.length < 32)) {
    error('PORTAL_TOKEN_SECRET es obligatoria en producción y debe tener al menos 32 caracteres');
  }

  // Base pública del frontend para los enlaces firmados de los recordatorios.
  const enlacesBaseUrl = texto(env, 'ENLACES_BASE_URL', produccion ? '' : 'http://localhost:3000');
  if (!enlacesBaseUrl) error('ENLACES_BASE_URL es obligatoria en producción');
  else if (!enlacesBaseUrl.startsWith('https://') && produccion) {
    error('ENLACES_BASE_URL debe usar https en producción');
  }

  // Google Calendar (etapa 2, anexo): OAuth todo o nada como Meta. Sin las cuatro
  // variables la integración queda deshabilitada; una parcial deja el flujo roto.
  const googleClientId = texto(env, 'GOOGLE_CLIENT_ID') || undefined;
  const googleClientSecret = texto(env, 'GOOGLE_CLIENT_SECRET') || undefined;
  const googleCalendarRedirectUri = texto(env, 'GOOGLE_CALENDAR_REDIRECT_URI') || undefined;
  const googleCalendarFrontendResultUrl =
    texto(env, 'GOOGLE_CALENDAR_FRONTEND_RESULT_URL') || undefined;
  const googleParcial = [
    googleClientId,
    googleClientSecret,
    googleCalendarRedirectUri,
    googleCalendarFrontendResultUrl,
  ].some((x) => x !== undefined);
  const googleCompleta = [
    googleClientId,
    googleClientSecret,
    googleCalendarRedirectUri,
    googleCalendarFrontendResultUrl,
  ].every((x) => x !== undefined && x !== '');
  if (googleParcial && !googleCompleta) {
    error(
      'GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_CALENDAR_REDIRECT_URI y GOOGLE_CALENDAR_FRONTEND_RESULT_URL se configuran juntas o no se configura ninguna',
    );
  }

  // KEK local de desarrollo/tests para el cifrado envelope de tokens de Google.
  // En producción la custodia la decide PA-2.10 (KMS/secret manager); mientras tanto
  // se exige una clave fuerte por entorno, igual que PORTAL_TOKEN_SECRET.
  let googleTokenEncryptionKey = texto(env, 'GOOGLE_TOKEN_ENCRYPTION_KEY');
  if (!googleTokenEncryptionKey && !produccion) {
    googleTokenEncryptionKey = randomBytes(32).toString('base64');
  }
  if (!googleTokenEncryptionKey || (produccion && googleTokenEncryptionKey.length < 32)) {
    error(
      'GOOGLE_TOKEN_ENCRYPTION_KEY es obligatoria en producción y debe tener al menos 32 caracteres',
    );
  }

  const sincronizacionCalendarioIntervaloMs = numero(
    env,
    'SINCRONIZACION_CALENDARIO_INTERVALO_MS',
    30000,
  );
  if (
    !Number.isInteger(sincronizacionCalendarioIntervaloMs) ||
    sincronizacionCalendarioIntervaloMs < 1000
  ) {
    error('SINCRONIZACION_CALENDARIO_INTERVALO_MS debe ser un entero mayor o igual a 1000');
  }

  // Sandbox desplegado (serverless): si DEV_LOGIN_CLAVE está configurada, el
  // login dev exige esa clave en el cuerpo — sin ella el endpoint queda abierto
  // solo en desarrollo local. WORKER_TICK_CLAVE habilita el disparo HTTP de los
  // workers (serverless no puede correr intervalos en segundo plano); sin ella
  // el endpoint de tick responde 404 como si no existiera.
  const devLoginClave = texto(env, 'DEV_LOGIN_CLAVE') || undefined;
  const workerTickClave = texto(env, 'WORKER_TICK_CLAVE') || undefined;

  return {
    nodeEnv: nodeEnv as Configuracion['nodeEnv'],
    port: numero(env, 'PORT', 3001),
    logLevel: texto(env, 'LOG_LEVEL', 'info'),
    dbDriver: dbDriver as Configuracion['dbDriver'],
    pgliteDataDir: texto(env, 'PGLITE_DATA_DIR', '.data/pglite'),
    databaseUrl,
    dbPoolMax,
    authDriver: authDriver as Configuracion['authDriver'],
    devAuthSecret,
    authJwtSecret,
    supabaseUrl,
    corsOrigins,
    trustProxy,
    bodyLimit: texto(env, 'BODY_LIMIT', '100kb'),
    cursorSecret,
    apiDocsEnabled,
    apiDocsUser,
    apiDocsPassword,
    throttleGlobalPorMinuto: numero(env, 'THROTTLE_GLOBAL_POR_MINUTO', 120),
    throttleAuthPorMinuto: numero(env, 'THROTTLE_AUTH_POR_MINUTO', 30),
    throttlePublicoPorMinuto: numero(env, 'THROTTLE_PUBLICO_POR_MINUTO', 60),
    throttleVerificacionPorMinuto: numero(env, 'THROTTLE_VERIFICACION_POR_MINUTO', 20),
    throttleVerificacionPorDia: numero(env, 'THROTTLE_VERIFICACION_POR_DIA', 300),
    throttleReservaPorMinuto: numero(env, 'THROTTLE_RESERVA_POR_MINUTO', 10),
    throttleWebhookPorMinuto: numero(env, 'THROTTLE_WEBHOOK_POR_MINUTO', 240),
    throttleFormularioPorMinuto: numero(env, 'THROTTLE_FORMULARIO_POR_MINUTO', 5),
    throttleFormularioPorDia: numero(env, 'THROTTLE_FORMULARIO_POR_DIA', 10),
    auditoriaRetencionDias,
    auditoriaCadenaHash: bool(env, 'AUDITORIA_CADENA_HASH', true),
    uploadsDir: texto(env, 'UPLOADS_DIR', 'uploads'),
    uploadsMaxBytes,
    storageDriver: storageDriver as Configuracion['storageDriver'],
    r2AccountId,
    r2Endpoint,
    r2AccessKeyId,
    r2SecretAccessKey,
    r2Bucket,
    metaWhatsappToken,
    metaWhatsappPhoneNumberId,
    metaWhatsappVerifyToken,
    metaWhatsappAppSecret,
    notificacionesIntervaloMs,
    portalTokenSecret,
    enlacesBaseUrl,
    googleClientId,
    googleClientSecret,
    googleCalendarRedirectUri,
    googleCalendarFrontendResultUrl,
    googleTokenEncryptionKey,
    sincronizacionCalendarioIntervaloMs,
    devLoginClave,
    workerTickClave,
  };
}

/** Configuración de CLI/operación. La API no declara ni necesita la URL directa. */
export function validarConfiguracionOperacion(
  env: Record<string, unknown>,
): ConfiguracionOperacion {
  const configuracion = validarConfiguracion(env);
  const produccion = configuracion.nodeEnv === 'production';
  const databaseUrlUnpooled =
    texto(env, 'DATABASE_URL_UNPOOLED') || texto(env, 'DATABASE_MIGRATION_URL') || undefined;
  if (databaseUrlUnpooled) {
    validarUrlPostgres('DATABASE_URL_UNPOOLED', databaseUrlUnpooled, produccion);
  } else if (configuracion.dbDriver === 'neon') {
    error('DATABASE_URL_UNPOOLED es obligatoria para migraciones y operación con DB_DRIVER=neon');
  }
  return { ...configuracion, databaseUrlUnpooled };
}
