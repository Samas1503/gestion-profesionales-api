import { FilaAuditoria } from '../auditoria.repository';

export type AuditoriaItem = {
  id: string;
  ocurridoEn: string;
  origen: string;
  accion: string;
  recursoTipo: string;
  recursoId: string | null;
  actorUserId: string | null;
  actorRoles: string[];
  requestId: string | null;
  metodo: string | null;
  ruta: string | null;
  status: number | null;
  resultado: string | null;
  ip: string | null;
  userAgent: string | null;
  diff: Record<string, unknown> | null;
};

export function isoConOffset(valor: unknown): string {
  if (valor instanceof Date) return valor.toISOString();
  const texto = String(valor);
  // PGlite devuelve timestamptz como texto; se normaliza a ISO 8601 con offset.
  const fecha = new Date(texto);
  return Number.isNaN(fecha.getTime()) ? texto : fecha.toISOString();
}

export function aItem(fila: FilaAuditoria): AuditoriaItem {
  return {
    id: fila.id,
    ocurridoEn: isoConOffset(fila.ocurrido_en),
    origen: fila.origen,
    accion: fila.accion,
    recursoTipo: fila.recurso_tipo,
    recursoId: fila.recurso_id,
    actorUserId: fila.actor_user_id,
    actorRoles: fila.actor_roles ?? [],
    requestId: fila.request_id,
    metodo: fila.metodo,
    ruta: fila.ruta,
    status: fila.status,
    resultado: fila.resultado,
    ip: fila.ip,
    userAgent: fila.user_agent,
    diff: fila.diff,
  };
}
