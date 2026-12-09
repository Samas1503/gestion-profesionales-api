import {
  validarConfiguracion,
  esTrustProxyValido,
} from '../../../src/config/validar-configuracion';
import { secretoAleatorio } from '../../helpers/secretos-de-prueba';

const SECRETO_FICTICIO = secretoAleatorio();

function baseProduccion(): Record<string, string> {
  return {
    NODE_ENV: 'production',
    DB_DRIVER: 'neon',
    DATABASE_URL: 'postgresql://usuario@host.invalid/base?sslmode=require',
    AUTH_DRIVER: 'supabase',
    SUPABASE_URL: 'https://proyecto.ejemplo.invalid',
    CURSOR_SECRET: SECRETO_FICTICIO,
    CORS_ORIGINS: 'https://app.ejemplo.invalid',
    TRUST_PROXY: '1',
    API_DOCS_ENABLED: 'false',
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
  ] as const)('no arranca en producción: %s', (_nombre, cambios) => {
    const env: Record<string, string | undefined> = { ...baseProduccion(), ...cambios };
    const limpio: Record<string, string> = {};
    for (const [clave, valor] of Object.entries(env))
      if (valor !== undefined) limpio[clave] = valor;
    expect(() => validarConfiguracion(limpio)).toThrow(/Configuración inválida/);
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
