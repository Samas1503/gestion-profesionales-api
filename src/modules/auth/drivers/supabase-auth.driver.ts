import { AuthDriver } from './auth-driver';

/**
 * Stub del driver de Supabase (fase 2). Cuando se implemente va a:
 *
 * - Verificar el JWT con `jose` contra el JWKS remoto de `${SUPABASE_URL}/auth/v1/.well-known/jwks.json`.
 * - Admitir solo los algoritmos `ES256` y `RS256`.
 * - Exigir issuer `${SUPABASE_URL}/auth/v1` y audience `authenticated`.
 * - Exigir `exp` y aplicar una tolerancia de reloj máxima de 30 segundos.
 * - Exigir `sub` UUID.
 * - Cachear el JWKS como máximo 10 minutos; un `kid` desconocido fuerza un
 *   refetch con límite de frecuencia.
 * - Jamás autorizar con `user_metadata` ni `app_metadata` (RN-0.7).
 *
 * Mientras tanto lanza al iniciar: una API con `AUTH_DRIVER=supabase` no arranca.
 */
export class SupabaseAuthDriver implements AuthDriver {
  readonly nombre = 'supabase' as const;
  constructor() {
    // TODO(fase-2): implementar la verificación JWKS descripta en el JSDoc de la clase.
    throw new Error('Driver de autenticación "supabase" no implementado todavía');
  }
  verificar(): Promise<{ userId: string }> {
    throw new Error('Driver de autenticación "supabase" no implementado todavía');
  }
}
