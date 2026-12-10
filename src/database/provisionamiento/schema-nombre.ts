// Nombres determinísticos y legibles de schemas tenant (ADR 0021):
// `tenant_<slug_seguro>_<uuid12>`, con los guiones del slug convertidos en guiones
// bajos y uuid12 = últimos 12 hex del UUID interno. El slug hace legible la
// institución; el sufijo evita colisiones si un slug se reusa después de una
// baja. El schema nunca viene del cliente: se deriva de control plane o se lee
// ya validado desde public.tenants. Nada de acá acepta input externo sin
// validar.

const REGEX_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const REGEX_SLUG_TENANT = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const REGEX_SCHEMA_TENANT = /^tenant_[a-z0-9]+(?:_[a-z0-9]+)*_[0-9a-f]{12}$/;

// Postgres limita identificadores a 63 bytes. `tenant_` (7) + `_` + UUID12
// (1+12) deja 43 caracteres ASCII para el slug.
export const MAX_LONGITUD_SLUG_TENANT = 43;
const MAX_LONGITUD_SCHEMA = 63;

/** Valida y normaliza un UUID (lowercase). Lanza error controlado si no es UUID. */
export function validarUuid(valor: string, etiqueta = 'tenantId'): string {
  const id = valor.trim().toLowerCase();
  if (!REGEX_UUID.test(id)) {
    throw new Error(`${etiqueta} inválido: se esperaba un UUID`);
  }
  return id;
}

/** Slug de control plane validado y acotado para que el schema entre en 63 bytes. */
export function validarSlugTenant(slug: string): string {
  const normalizado = slug.trim().toLowerCase();
  if (!REGEX_SLUG_TENANT.test(normalizado)) {
    throw new Error('Slug de tenant inválido para derivar schema');
  }
  if (normalizado.length > MAX_LONGITUD_SLUG_TENANT) {
    throw new Error(`Slug de tenant demasiado largo: máximo ${MAX_LONGITUD_SLUG_TENANT}`);
  }
  return normalizado;
}

/**
 * Deriva `tenant_<slug_seguro>_<uuid12>`. Los guiones del slug se convierten
 * en `_` para tener un identificador Postgres simple y sin comillas. El sufijo
 * son los últimos 12 hex del UUID: suficiente para evitar colisiones de slugs
 * reutilizados sin esconder el nombre legible de la institución.
 */
export function nombreSchemaTenant(tenantId: string, slug: string): string {
  const id = validarUuid(tenantId);
  const slugSeguro = validarSlugTenant(slug).replaceAll('-', '_');
  const sufijo = id.replaceAll('-', '').slice(-12);
  return validarNombreSchemaTenant(`tenant_${slugSeguro}_${sufijo}`);
}

/** Valida la forma interna del schema y su límite de identificador Postgres. */
export function validarNombreSchemaTenant(nombre: string): string {
  if (!REGEX_SCHEMA_TENANT.test(nombre) || nombre.length > MAX_LONGITUD_SCHEMA) {
    throw new Error('Nombre de schema de tenant inválido');
  }
  return nombre;
}
