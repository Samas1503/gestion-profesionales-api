export const AUTH_DRIVER = Symbol('AUTH_DRIVER');
export interface AuthDriver {
  readonly nombre: 'dev' | 'supabase';
  verificar(token: string): Promise<{ userId: string }>;
}
