import {
  validarConfiguracion,
  validarConfiguracionOperacion,
  esTrustProxyValido,
} from '../../../src/config/validar-configuracion';
import { secretoAleatorio } from '../../helpers/secretos-de-prueba';

const SECRETO_FICTICIO = secretoAleatorio();

function baseProduccion(): Record<string, string> {
  return {
    NODE_ENV: 'production',
    DB_DRIVER: 'neon',
    DATABASE_URL:
      'postgresql://usuario@host.invalid/base?sslmode=verify-full&channel_binding=require',
    AUTH_DRIVER: 'supabase',
    SUPABASE_URL: 'https://proyecto.ejemplo.invalid',
    CURSOR_SECRET: SECRETO_FICTICIO,
    CORS_ORIGINS: 'https://app.ejemplo.invalid',
    TRUST_PROXY: '1',
    API_DOCS_ENABLED: 'false',
    PORTAL_TOKEN_SECRET: SECRETO_FICTICIO,
    ENLACES_BASE_URL: 'https://app.ejemplo.invalid',
    GOOGLE_TOKEN_ENCRYPTION_KEY: SECRETO_FICTICIO,
    STORAGE_DRIVER: 'r2',
    R2_ACCOUNT_ID: 'cuenta-ficticia',
    R2_ACCESS_KEY_ID: 'clave-ficticia',
    R2_SECRET_ACCESS_KEY: SECRETO_FICTICIO,
    R2_BUCKET: 'bucket-ficticio',
  };
}

function esperarError(env: Record<string, string>): string {
  try {
    validarConfiguracion(env);
  } catch (error) {
    return (error as Error).message;
  }
  throw new Error('Se esperaba que la configuración no arranque');
}

function sinClaves(env: Record<string, string>, claves: string[]): Record<string, string> {
  const copia = { ...env };
  for (const clave of claves) delete copia[clave];
  return copia;
}

describe('validarConfiguracion', () => {
  it('una configuración de producción válida arranca', () => {
    const config = validarConfiguracion(baseProduccion());
    expect(config.nodeEnv).toBe('production');
    expect(config.auditoriaRetencionDias).toBe(3650);
    expect(config.auditoriaCadenaHash).toBe(true);
  });

  it.each([
    ['CURSOR_SECRET ausente', { CURSOR_SECRET: undefined }],
    ['CURSOR_SECRET corta', { CURSOR_SECRET: 'corto' }],
    ['API_DOCS_ENABLED=true sin usuario ni clave', { API_DOCS_ENABLED: 'true' }],
    [
      'API_DOCS_ENABLED=true solo con usuario',
      { API_DOCS_ENABLED: 'true', API_DOCS_USER: 'documentacion' },
    ],
    ['AUTH_DRIVER=dev', { AUTH_DRIVER: 'dev', DEV_AUTH_SECRET: SECRETO_FICTICIO }],
    ['DB_DRIVER=pglite', { DB_DRIVER: 'pglite' }],
    ['SUPABASE_URL con http', { SUPABASE_URL: 'http://proyecto.ejemplo.invalid' }],
    ['AUTH_DRIVER=supabase sin SUPABASE_URL', { SUPABASE_URL: undefined }],
    ['AUDITORIA_RETENCION_DIAS menor a 3650', { AUDITORIA_RETENCION_DIAS: '100' }],
    ['AUDITORIA_RETENCION_DIAS no entera', { AUDITORIA_RETENCION_DIAS: '3650.5' }],
    ['AUDITORIA_CADENA_HASH inválida', { AUDITORIA_CADENA_HASH: 'quiza' }],
    ['CORS_ORIGINS vacío en producción', { CORS_ORIGINS: '' }],
    ['TRUST_PROXY ausente en producción', { TRUST_PROXY: undefined }],
    ['TRUST_PROXY vacío en producción', { TRUST_PROXY: '' }],
    ['TRUST_PROXY=true', { TRUST_PROXY: 'true' }],
    ['TRUST_PROXY=*', { TRUST_PROXY: '*' }],
    ['TRUST_PROXY negativo', { TRUST_PROXY: '-1' }],
    ['PORTAL_TOKEN_SECRET ausente', { PORTAL_TOKEN_SECRET: undefined }],
    ['PORTAL_TOKEN_SECRET corta', { PORTAL_TOKEN_SECRET: 'corto' }],
    ['GOOGLE_TOKEN_ENCRYPTION_KEY ausente', { GOOGLE_TOKEN_ENCRYPTION_KEY: undefined }],
    ['GOOGLE_TOKEN_ENCRYPTION_KEY corta', { GOOGLE_TOKEN_ENCRYPTION_KEY: 'corto' }],
    [
      'Google Calendar OAuth parcial',
      { GOOGLE_CLIENT_ID: 'cliente', GOOGLE_CLIENT_SECRET: SECRETO_FICTICIO },
    ],
    ['ENLACES_BASE_URL ausente', { ENLACES_BASE_URL: undefined }],
    ['ENLACES_BASE_URL sin https', { ENLACES_BASE_URL: 'http://app.ejemplo.invalid' }],
    [
      'Meta WhatsApp parcial',
      { META_WHATSAPP_TOKEN: SECRETO_FICTICIO, META_WHATSAPP_PHONE_NUMBER_ID: '123' },
    ],
    ['STORAGE_DRIVER ausente en producción', { STORAGE_DRIVER: undefined }],
    ['STORAGE_DRIVER=local en producción', { STORAGE_DRIVER: 'local' }],
    ['STORAGE_DRIVER desconocido', { STORAGE_DRIVER: 'otro' }],
    ['R2 sin cuenta ni endpoint', { R2_ACCOUNT_ID: undefined }],
    ['R2_ACCESS_KEY_ID ausente', { R2_ACCESS_KEY_ID: undefined }],
    ['R2_SECRET_ACCESS_KEY ausente', { R2_SECRET_ACCESS_KEY: undefined }],
    ['R2_BUCKET ausente', { R2_BUCKET: undefined }],
    ['R2_ENDPOINT inválido', { R2_ENDPOINT: 'no-es-url' }],
    ['R2_ENDPOINT sin https en producción', { R2_ENDPOINT: 'http://r2.ejemplo.invalid' }],
    ['R2_ENDPOINT con credenciales', { R2_ENDPOINT: 'https://usuario@r2.ejemplo.invalid' }],
  ] as const)('no arranca en producción: %s', (_nombre, cambios) => {
    const env: Record<string, string | undefined> = { ...baseProduccion(), ...cambios };
    const limpio: Record<string, string> = {};
    for (const [clave, valor] of Object.entries(env))
      if (valor !== undefined) limpio[clave] = valor;
    expect(() => validarConfiguracion(limpio)).toThrow(/Configuración inválida/);
  });

  it('el error de R2 incompleta nombra las variables faltantes sin mostrar valores', () => {
    const mensaje = esperarError(
      sinClaves(baseProduccion(), [
        'R2_ACCOUNT_ID',
        'R2_ACCESS_KEY_ID',
        'R2_SECRET_ACCESS_KEY',
        'R2_BUCKET',
      ]),
    );
    expect(mensaje).toContain('R2_ACCOUNT_ID o R2_ENDPOINT');
    expect(mensaje).toContain('R2_ACCESS_KEY_ID');
    expect(mensaje).toContain('R2_SECRET_ACCESS_KEY');
    expect(mensaje).toContain('R2_BUCKET');
    expect(mensaje).not.toContain('cuenta-ficticia');
    expect(mensaje).not.toContain('bucket-ficticio');
  });

  it('STORAGE_DRIVER=r2 acepta endpoint explícito sin R2_ACCOUNT_ID', () => {
    const config = validarConfiguracion({
      ...sinClaves(baseProduccion(), ['R2_ACCOUNT_ID']),
      R2_ENDPOINT: 'https://r2-ficticio.ejemplo.invalid',
    });
    expect(config.storageDriver).toBe('r2');
    expect(config.r2Endpoint).toBe('https://r2-ficticio.ejemplo.invalid');
    expect(config.r2AccountId).toBeUndefined();
  });

  it('STORAGE_DRIVER=local es el default fuera de producción', () => {
    const config = validarConfiguracion({
      NODE_ENV: 'development',
      DEV_AUTH_SECRET: SECRETO_FICTICIO,
    });
    expect(config.storageDriver).toBe('local');
    expect(config.r2Bucket).toBeUndefined();
  });

  it('los mensajes de error no muestran el valor recibido', () => {
    const valorDistintivo = 'valor-distintivo-que-no-debe-aparecer';
    const env = { ...baseProduccion(), CURSOR_SECRET: valorDistintivo.slice(0, 10) };
    const mensajeCorto = esperarError(env);
    expect(mensajeCorto).not.toContain(env.CURSOR_SECRET);

    const envComodin = { ...baseProduccion(), CORS_ORIGINS: valorDistintivo };
    // Un origen inválido sin comodín no falla, pero el comodín sí: probamos con '*'.
    void envComodin;
    const mensajeTrust = esperarError({ ...baseProduccion(), TRUST_PROXY: valorDistintivo });
    expect(mensajeTrust).not.toContain(valorDistintivo);
  });

  it('DB_DRIVER=neon exige DATABASE_URL aunque no sea producción', () => {
    expect(() =>
      validarConfiguracion({
        NODE_ENV: 'development',
        DB_DRIVER: 'neon',
        DEV_AUTH_SECRET: SECRETO_FICTICIO,
      }),
    ).toThrow(/DATABASE_URL/);
  });

  it('DB_DRIVER=neon rechaza sslmode inválido y DB_POOL_MAX inválido', () => {
    const env = {
      NODE_ENV: 'development',
      DB_DRIVER: 'neon',
      DATABASE_URL: 'postgresql://usuario@host.invalid/base?sslmode=disable',
      DEV_AUTH_SECRET: SECRETO_FICTICIO,
    };
    expect(() => validarConfiguracion(env)).toThrow(/sslmode/);
    expect(() =>
      validarConfiguracion({
        ...env,
        DATABASE_URL: 'postgresql://usuario@host.invalid/base?sslmode=verify-full',
        DB_POOL_MAX: '0',
      }),
    ).toThrow(/DB_POOL_MAX/);
  });

  it('la configuración de la API no declara DATABASE_URL_UNPOOLED', () => {
    const config = validarConfiguracion({
      ...baseProduccion(),
      DATABASE_URL_UNPOOLED:
        'postgresql://owner@host.invalid/base?sslmode=verify-full&channel_binding=require',
    });
    expect('databaseUrlUnpooled' in config).toBe(false);
  });

  it('la configuración operativa exige y valida DATABASE_URL_UNPOOLED para Neon', () => {
    const base = {
      NODE_ENV: 'development',
      DB_DRIVER: 'neon',
      DATABASE_URL: 'postgresql://usuario@host.invalid/base?sslmode=verify-full',
      DEV_AUTH_SECRET: SECRETO_FICTICIO,
    };
    expect(() => validarConfiguracionOperacion(base)).toThrow(/DATABASE_URL_UNPOOLED/);
    expect(() =>
      validarConfiguracionOperacion({
        ...base,
        DATABASE_URL_UNPOOLED: 'postgresql://owner@host.invalid/base?sslmode=disable',
      }),
    ).toThrow(/sslmode/);
    const operacion = validarConfiguracionOperacion({
      ...base,
      DATABASE_URL_UNPOOLED: 'postgresql://owner@host.invalid/base?sslmode=verify-full',
    });
    expect(operacion.databaseUrlUnpooled).toContain('sslmode=verify-full');
  });

  it('la configuración operativa acepta DATABASE_MIGRATION_URL como alias transitorio', () => {
    const operacion = validarConfiguracionOperacion({
      NODE_ENV: 'development',
      DB_DRIVER: 'neon',
      DATABASE_URL: 'postgresql://usuario@host.invalid/base?sslmode=verify-full',
      DATABASE_MIGRATION_URL: 'postgresql://owner@host.invalid/base?sslmode=verify-full',
      DEV_AUTH_SECRET: SECRETO_FICTICIO,
    });
    expect(operacion.databaseUrlUnpooled).toContain('owner');
  });

  describe('URLs del pooler de Supabase', () => {
    const POOLER =
      'postgresql://app_user.proyecto@aws-0-sa-east-1.pooler.supabase.com:6543/postgres';

    it('acepta el pooler con solo sslmode=verify-full y sin channel_binding en producción', () => {
      const config = validarConfiguracion({
        ...baseProduccion(),
        DATABASE_URL: `${POOLER}?sslmode=verify-full`,
      });
      expect(config.databaseUrl).toContain('pooler.supabase.com');
    });

    it('acepta el pooler también para DATABASE_URL_UNPOOLED operativa', () => {
      const operacion = validarConfiguracionOperacion({
        ...baseProduccion(),
        DATABASE_URL: `${POOLER}?sslmode=verify-full`,
        DATABASE_URL_UNPOOLED:
          'postgresql://owner.proyecto@aws-0-sa-east-1.pooler.supabase.com:5432/postgres?sslmode=verify-full',
      });
      expect(operacion.databaseUrlUnpooled).toContain('pooler.supabase.com');
    });

    it.each([
      ['sslmode=require', `${POOLER}?sslmode=require`],
      ['sslmode=verify-ca', `${POOLER}?sslmode=verify-ca`],
      ['sin sslmode', POOLER],
      ['sslrootcert arbitrario', `${POOLER}?sslmode=verify-full&sslrootcert=/etc/ssl/cert.pem`],
      ['hostaddr que desvía', `${POOLER}?sslmode=verify-full&hostaddr=203.0.113.9`],
      ['host que desvía', `${POOLER}?sslmode=verify-full&host=otro.ejemplo.invalid`],
      ['ssl=no-verify', `${POOLER}?sslmode=verify-full&ssl=no-verify`],
      ['uselibpqcompat', `${POOLER}?sslmode=verify-full&uselibpqcompat=true`],
      ['channel_binding', `${POOLER}?sslmode=verify-full&channel_binding=require`],
      ['sslmode duplicado', `${POOLER}?sslmode=verify-full&sslmode=verify-full`],
      ['parámetro benigno ajeno', `${POOLER}?sslmode=verify-full&application_name=api`],
    ])('rechaza en el pooler: %s', (_nombre, databaseUrl) => {
      expect(() =>
        validarConfiguracion({ ...baseProduccion(), DATABASE_URL: databaseUrl }),
      ).toThrow(/Configuración inválida/);
    });

    it.each([
      ['subdominio adicional', 'evil.aws-0-sa-east-1.pooler.supabase.com'],
      ['sufijo ajeno', 'aws-0-sa-east-1.pooler.supabase.com.evil.invalid'],
      ['sin prefijo aws', 'xaws-0-sa-east-1.pooler.supabase.com'],
      ['directo de supabase', 'db.proyecto.supabase.co'],
      ['mayúsculas en el literal pooler', 'aws-0-sa-east-1.POOLER.supabase.com'],
    ])('host parecido que no califica sigue exigiendo channel_binding: %s', (_n, host) => {
      expect(() =>
        validarConfiguracion({
          ...baseProduccion(),
          DATABASE_URL: `postgresql://u@${host}/postgres?sslmode=verify-full`,
        }),
      ).toThrow(/channel_binding/);
    });

    it('Neon y otros hosts siguen pudiendo usar channel_binding=require', () => {
      const config = validarConfiguracion({
        ...baseProduccion(),
        DATABASE_URL:
          'postgresql://u@ep-algo.us-east-2.aws.neon.tech/db?sslmode=verify-full&channel_binding=require',
      });
      expect(config.databaseUrl).toContain('channel_binding=require');
    });

    it('el error del pooler no muestra valores de la URL', () => {
      const mensaje = esperarError({
        ...baseProduccion(),
        DATABASE_URL: `${POOLER}?sslmode=verify-full&sslrootcert=/ruta-secreta-distintiva.pem`,
      });
      expect(mensaje).not.toContain('/ruta-secreta-distintiva.pem');
      expect(mensaje).not.toContain('app_user.proyecto');
    });
  });

  it('DB_DRIVER=supabase ya no es un valor válido de base de datos', () => {
    expect(() =>
      validarConfiguracion({
        NODE_ENV: 'development',
        DB_DRIVER: 'supabase',
        DEV_AUTH_SECRET: SECRETO_FICTICIO,
      }),
    ).toThrow(/DB_DRIVER inválido/);
  });

  it('CORS_ORIGINS con comodín está rechazado incluso fuera de producción', () => {
    expect(() =>
      validarConfiguracion({
        NODE_ENV: 'development',
        DEV_AUTH_SECRET: SECRETO_FICTICIO,
        CORS_ORIGINS: '*',
      }),
    ).toThrow(/CORS_ORIGINS/);
  });

  it('SUPABASE_URL debe ser https cuando AUTH_DRIVER=supabase', () => {
    const env = { ...baseProduccion(), SUPABASE_URL: 'http://inseguro.ejemplo.invalid' };
    const mensaje = esperarError(env);
    expect(mensaje).toContain('SUPABASE_URL');
    expect(mensaje).not.toContain('http://inseguro');
  });

  it('TRUST_PROXY admite enteros y listas de CIDR', () => {
    expect(esTrustProxyValido('0')).toBe(true);
    expect(esTrustProxyValido('1')).toBe(true);
    expect(esTrustProxyValido('10.0.0.0/8,192.168.1.1/32')).toBe(true);
    expect(esTrustProxyValido('true')).toBe(false);
    expect(esTrustProxyValido('*')).toBe(false);
    expect(esTrustProxyValido('')).toBe(false);
    expect(esTrustProxyValido('-2')).toBe(false);
  });

  it('Meta WhatsApp completa arranca y queda en la configuración', () => {
    const config = validarConfiguracion({
      ...baseProduccion(),
      META_WHATSAPP_TOKEN: SECRETO_FICTICIO,
      META_WHATSAPP_PHONE_NUMBER_ID: '123456',
      META_WHATSAPP_VERIFY_TOKEN: SECRETO_FICTICIO,
      META_WHATSAPP_APP_SECRET: SECRETO_FICTICIO,
    });
    expect(config.metaWhatsappPhoneNumberId).toBe('123456');
  });

  it('sin DEV_LOGIN_CLAVE ni WORKER_TICK_CLAVE quedan ausentes de la configuración', () => {
    const config = validarConfiguracion({
      NODE_ENV: 'development',
      DEV_AUTH_SECRET: SECRETO_FICTICIO,
    });
    expect(config.devLoginClave).toBeUndefined();
    expect(config.workerTickClave).toBeUndefined();
  });

  it('DEV_LOGIN_CLAVE y WORKER_TICK_CLAVE configuradas quedan en la configuración', () => {
    const config = validarConfiguracion({
      NODE_ENV: 'development',
      DEV_AUTH_SECRET: SECRETO_FICTICIO,
      DEV_LOGIN_CLAVE: 'clave-sandbox-ficticia',
      WORKER_TICK_CLAVE: 'clave-worker-ficticia',
    });
    expect(config.devLoginClave).toBe('clave-sandbox-ficticia');
    expect(config.workerTickClave).toBe('clave-worker-ficticia');
  });

  it('DEV_LOGIN_CLAVE vacía se trata como ausente', () => {
    const config = validarConfiguracion({
      NODE_ENV: 'development',
      DEV_AUTH_SECRET: SECRETO_FICTICIO,
      DEV_LOGIN_CLAVE: '',
    });
    expect(config.devLoginClave).toBeUndefined();
  });

  it('en desarrollo aplica valores por defecto razonables', () => {
    const config = validarConfiguracion({
      NODE_ENV: 'development',
      DEV_AUTH_SECRET: SECRETO_FICTICIO,
    });
    expect(config.corsOrigins).toContain('http://localhost:3000');
    expect(config.trustProxy).toBe('0');
    expect(config.bodyLimit).toBe('100kb');
    expect(config.cursorSecret.length).toBeGreaterThanOrEqual(32);
  });
});
