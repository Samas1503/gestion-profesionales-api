/**
 * Derivación de la acción de la fila de solicitud a partir de la plantilla
 * de la ruta y el método, cuando el handler no tiene @AccionAuditoria.
 */

const RECURSOS: Record<string, string> = {
  profesionales: 'profesional',
  documentos: 'documento',
  'tipos-documento': 'tipo_documento',
  contenidos: 'contenido',
  credencial: 'credencial',
  credenciales: 'credencial',
  verificacion: 'verificacion',
  usuarios: 'usuario',
  auditoria: 'auditoria',
  padron: 'padron',
  me: 'sesion',
};

function singularSimple(segmento: string): string {
  if (RECURSOS[segmento]) return RECURSOS[segmento];
  if (segmento.endsWith('es') && segmento.length > 3) return segmento.slice(0, -2);
  if (segmento.endsWith('s') && segmento.length > 2) return segmento.slice(0, -1);
  return segmento;
}

function normalizar(segmento: string): string {
  return segmento
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z_]/g, '_');
}

export type AccionDerivada = { recurso: string; accion: string };

/**
 * plantilla: por ejemplo '/v1/profesionales/:id'. Devuelve el recurso del
 * último segmento estático y la acción `<recurso>.<verbo>`.
 */
export function derivarAccion(
  plantilla: string,
  metodo: string,
  parametros: Record<string, unknown>,
): AccionDerivada {
  const segmentos = plantilla.split('/').filter(Boolean);
  const estaticos = segmentos.filter((s) => !s.startsWith(':') && s !== 'v1');
  const ultimo = estaticos[estaticos.length - 1] ?? 'ruta';
  const recurso = normalizar(singularSimple(ultimo)) || 'ruta';
  const tieneId = Object.values(parametros ?? {}).some(
    (v) => typeof v === 'string' && v.length > 0,
  );
  let verbo: string;
  switch (metodo.toUpperCase()) {
    case 'GET':
      verbo = tieneId ? 'consultar' : 'listar';
      break;
    case 'POST':
      verbo = 'crear';
      break;
    case 'PATCH':
    case 'PUT':
      verbo = 'actualizar';
      break;
    case 'DELETE':
      verbo = 'eliminar';
      break;
    default:
      verbo = 'consultar';
  }
  return { recurso, accion: `${recurso}.${verbo}` };
}

export function resultadoPorStatus(status: number): 'exito' | 'denegado' | 'fallido' | 'error' {
  if (status < 400) return 'exito';
  if (status === 401 || status === 403 || status === 429) return 'denegado';
  if (status < 500) return 'fallido';
  return 'error';
}
