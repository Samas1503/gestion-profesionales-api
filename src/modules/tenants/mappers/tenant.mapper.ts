import { TenantEntity } from '../entities/tenant.entity';

export type FilaTenant = {
  id: string;
  slug: string;
  nombre: string;
  tipo: string;
  zona_horaria: string;
};

export function mapearTenant(fila: FilaTenant): TenantEntity {
  return {
    id: fila.id,
    slug: fila.slug,
    nombre: fila.nombre,
    tipo: fila.tipo,
    zonaHoraria: fila.zona_horaria,
  };
}
