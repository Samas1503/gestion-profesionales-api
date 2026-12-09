export type DbDriverNombre = 'pglite' | 'neon' | 'supabase';
export type AuthDriverNombre = 'dev' | 'supabase';
export type NodeEnv = 'development' | 'test' | 'production';

export interface Configuracion {
  nodeEnv: NodeEnv;
  port: number;
  logLevel: string;
  dbDriver: DbDriverNombre;
  pgliteDataDir: string;
  databaseUrl?: string;
  databaseUrlUnpooled?: string;
  authDriver: AuthDriverNombre;
  devAuthSecret?: string;
  supabaseUrl?: string;
  corsOrigins: string[];
  trustProxy: string;
  bodyLimit: string;
  cursorSecret: string;
  apiDocsEnabled: boolean;
  apiDocsUser?: string;
  apiDocsPassword?: string;
  throttleGlobalPorMinuto: number;
  throttleAuthPorMinuto: number;
  throttlePublicoPorMinuto: number;
  throttleVerificacionPorMinuto: number;
  throttleVerificacionPorDia: number;
  auditoriaRetencionDias: number;
  auditoriaCadenaHash: boolean;
}
