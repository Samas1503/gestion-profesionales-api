/**
 * Códigos persistidos en membresias.rol.
 * El público general no tiene fila: entra sin sesión.
 * La correspondencia con los nombres de la propuesta y lo que cada uno
 * puede ver todavía tiene puntos abiertos. Ver docs/roles-y-permisos.md.
 * El rol comision se eliminó el 2026-12-09 por decisión del responsable.
 * administrador_plataforma no vive en membresias (etapa 6, no implementado).
 */
export const ROLES = [
  'presidencia',
  'secretaria',
  'tesoreria',
  'administrador_institucion',
  'profesional',
  'paciente',
] as const;

export type Rol = (typeof ROLES)[number];
