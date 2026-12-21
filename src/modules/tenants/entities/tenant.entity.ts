/** Tenant tal como lo devuelve la API. */
export type TenantEntity = {
  id: string;
  slug: string;
  nombre: string;
  tipo: string;
  zonaHoraria: string;
};
