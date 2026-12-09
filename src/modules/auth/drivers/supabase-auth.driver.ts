import { AuthDriver } from './auth-driver';
export class SupabaseAuthDriver implements AuthDriver {
  readonly nombre = 'supabase' as const;
  verificar(): Promise<{ userId: string }> {
    // TODO(fase-2): JWKS de SUPABASE_URL, ES256/RS256, iss/aud/exp y cache <= 10 minutos según RN-0.7.
    throw new Error('Driver de autenticación "supabase" no implementado todavía');
  }
}
