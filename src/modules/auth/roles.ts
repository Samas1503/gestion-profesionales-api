/**
 * Códigos persistidos en membresias.rol.
 * El público general no tiene fila: entra sin sesión.
 * La correspondencia con los nombres de la propuesta y lo que cada uno
 * puede ver todavía tiene puntos abiertos. Ver docs/roles-y-permisos.md.
 */
export const ROLES = [
  'presidencia',
  'secretaria',
  'tesoreria',
  'comision',
  'profesional',
  'paciente',
] as const;

export type Rol = (typeof ROLES)[number];
