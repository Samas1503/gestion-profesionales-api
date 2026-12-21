export type DbDriverNombre = 'pglite' | 'neon';
export type AuthDriverNombre = 'dev' | 'supabase' | 'propio';
export type NodeEnv = 'development' | 'test' | 'production';

export interface Configuracion {
  nodeEnv: NodeEnv;
  port: number;
  logLevel: string;
  dbDriver: DbDriverNombre;
  pgliteDataDir: string;
  databaseUrl?: string;
  dbPoolMax: number;
  authDriver: AuthDriverNombre;
  devAuthSecret?: string;
  authJwtSecret?: string;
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
  uploadsDir: string;
  uploadsMaxBytes: number;
  throttleReservaPorMinuto: number;
  throttleWebhookPorMinuto: number;
  throttleFormularioPorMinuto: number;
  throttleFormularioPorDia: number;
  metaWhatsappToken?: string;
  metaWhatsappPhoneNumberId?: string;
  metaWhatsappVerifyToken?: string;
  metaWhatsappAppSecret?: string;
  notificacionesIntervaloMs: number;
  portalTokenSecret: string;
  enlacesBaseUrl: string;
  googleClientId?: string;
  googleClientSecret?: string;
  googleCalendarRedirectUri?: string;
  googleCalendarFrontendResultUrl?: string;
  googleTokenEncryptionKey: string;
  sincronizacionCalendarioIntervaloMs: number;
  devLoginClave?: string;
  workerTickClave?: string;
}

export type ConfiguracionOperacion = Configuracion & {
  databaseUrlUnpooled?: string;
};
