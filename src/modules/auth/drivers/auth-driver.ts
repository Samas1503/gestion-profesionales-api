export const AUTH_DRIVER = Symbol('AUTH_DRIVER');

/** Identidad mínima verificada por el proveedor externo detrás del driver. */
export type IdentidadExterna = {
  userId: string;
  /** Email verificado por el proveedor cuando el token lo transporta. */
  email?: string | null;
  emailVerificado?: boolean;
  /** Proveedor federado original (por ejemplo `google`), si el driver lo conoce. */
  proveedorExterno?: string | null;
};

export interface AuthDriver {
  readonly nombre: 'dev' | 'supabase' | 'propio';
  verificar(token: string): Promise<IdentidadExterna>;
}
