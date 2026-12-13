/**
 * Generador de docs/matriz-endpoints-roles.md (WI-R).
 * Funciones puras: toman el documento OpenAPI de la app y la MATRIZ de permisos
 * y producen la tabla endpoint × actor. El documento es derivado: un endpoint
 * nuevo cambia la salida y rompe el test de coherencia hasta regenerarlo.
 */
import type { OpenAPIObject, OperationObject } from '@nestjs/swagger';
import { ACTORES, Actor, Alcance, MATRIZ } from '../../../src/modules/permisos/matriz';

export type OperacionDescubierta = {
  metodo: 'get' | 'post' | 'patch' | 'put' | 'delete';
  ruta: string;
  operationId: string;
  permiso: string | null;
  roles: string[] | null;
  esStub: boolean;
  esSoloAutenticado: boolean;
};

const METODOS = ['get', 'post', 'patch', 'put', 'delete'] as const;

/**
 * Módulos de las etapas 4 y 5 todavía stub: no publican x-roles y deben
 * responder 403 a todo actor autenticado (deny by default). La etapa 2 ya es
 * real: turnos, agenda, pacientes/…/turnos, notificaciones, webhooks de Meta
 * (públicos) y el portal del paciente salieron del stub.
 */
export const PREFIJOS_STUB = ['/v1/historias-clinicas', '/v1/finanzas'];

/**
 * Rutas @SoloAutenticado(): exigen token válido pero no membresía ni permiso.
 * Pendiente al integrador: que SoloAutenticado publique x-roles en Swagger (D25)
 * para que esta lista desaparezca.
 */
export const RUTAS_SOLO_AUTENTICADO = ['post /v1/usuarios/registro'];

export function esRutaStub(ruta: string): boolean {
  return PREFIJOS_STUB.some((p) => ruta === p || ruta.startsWith(`${p}/`));
}

/** Recorre el documento OpenAPI y devuelve las operaciones bajo /v1, ordenadas. */
export function extraerOperaciones(documento: OpenAPIObject): OperacionDescubierta[] {
  const operaciones: OperacionDescubierta[] = [];
  for (const [ruta, item] of Object.entries(documento.paths ?? {})) {
    if (!ruta.startsWith('/v1')) continue;
    for (const metodo of METODOS) {
      const operacion = (item as Record<string, unknown>)[metodo] as
        (OperationObject & Record<string, unknown>) | undefined;
      if (!operacion) continue;
      const roles = operacion['x-roles'];
      operaciones.push({
        metodo,
        ruta,
        operationId: operacion.operationId ?? `${metodo} ${ruta}`,
        permiso:
          typeof operacion['x-permiso'] === 'string' ? (operacion['x-permiso'] as string) : null,
        roles: Array.isArray(roles) ? (roles as string[]) : null,
        esStub: esRutaStub(ruta),
        esSoloAutenticado: RUTAS_SOLO_AUTENTICADO.includes(`${metodo} ${ruta}`),
      });
    }
  }
  operaciones.sort((a, b) =>
    a.ruta === b.ruta
      ? METODOS.indexOf(a.metodo) - METODOS.indexOf(b.metodo)
      : a.ruta.localeCompare(b.ruta),
  );
  return operaciones;
}

export function alcanceDe(permiso: string, actor: Actor): Alcance | null {
  const filaEncontrada = MATRIZ.find((f) => f.permiso === permiso);
  return filaEncontrada ? filaEncontrada.alcances[actor] : null;
}

const ROTULOS: Record<Alcance, string> = {
  si: 'Sí',
  propio: 'Propio',
  no: 'No',
  a_definir: 'A definir',
};

function celda(op: OperacionDescubierta, actor: Actor): string {
  if (op.esStub) return 'No (stub)';
  if (op.roles?.includes('publico')) return 'Público';
  if (op.esSoloAutenticado) return 'Sí (autenticado)';
  if (!op.permiso) return '¿?';
  const alcance = alcanceDe(op.permiso, actor);
  if (alcance === null) return 'No †';
  return ROTULOS[alcance];
}

function celdaSinToken(op: OperacionDescubierta): string {
  if (op.roles?.includes('publico')) return 'Público';
  return '401';
}

/** Genera el contenido completo de docs/matriz-endpoints-roles.md. */
export function generarMarkdown(operaciones: OperacionDescubierta[]): string {
  const sinFila = [
    ...new Set(
      operaciones
        .filter((op) => !op.esStub && op.permiso && alcanceDe(op.permiso, 'secretaria') === null)
        .map((op) => op.permiso as string),
    ),
  ];
  const columnas = [...ACTORES.map((a) => a.replaceAll('_', ' ')), 'Sin token o inválido'];
  const lineas: string[] = [
    '# Matriz endpoint × rol',
    '',
    '<!-- Generado por test/e2e/matriz-roles/generar-documento.ts. No editar a mano: -->',
    '<!-- regenerar con REGENERAR_DOCS=1 npx jest test/e2e/matriz-roles/documento-coherente -->',
    '',
    'Cada endpoint de la API bajo `/v1` cruzado con los actores del sistema. La tabla se',
    'deriva del documento Swagger de la propia aplicación (extensiones `x-permiso` y',
    '`x-roles` que publican `@RequierePermiso`, `@Roles` y `@Publico`) y de la matriz de',
    'permisos de `src/modules/permisos/matriz.ts`. El test e2e de la matriz recorre estas',
    'mismas combinaciones y verifica el comportamiento real de los guards.',
    '',
    'Nota de decisión: **2026-12-09: se elimina el rol comision; roles finales:',
    'presidencia, secretaria, tesoreria, administrador_institucion, profesional, paciente,',
    'administrador_plataforma y público.**',
    '',
    'Ver también [docs/seguridad/matriz-roles-permisos.md](seguridad/matriz-roles-permisos.md),',
    'la matriz permiso × rol de la que sale esta tabla.',
    '',
    'Leyenda: **Sí** (acceso), **Propio** (acceso acotado a lo propio), **No** (403),',
    '**A definir** (la matriz no lo resuelve y deniega), **Público** (sin autenticación),',
    '**No (stub)** (módulo de etapa 2, 4 o 5 todavía stub: 403 a todo actor autenticado),',
    '**Sí (autenticado)** (exige solo token válido, sin membresía), **No †** (permiso sin',
    'fila en la matriz: deny by default), **401** (sin token o token inválido).',
    '',
    `| Endpoint | Operación | Permiso | ${columnas.join(' | ')} |`,
    `| --- | --- | --- | ${columnas.map(() => '---').join(' | ')} |`,
  ];
  for (const op of operaciones) {
    const celdas = [...ACTORES.map((a) => celda(op, a)), celdaSinToken(op)];
    lineas.push(
      `| \`${op.metodo.toUpperCase()} ${op.ruta}\` | \`${op.operationId}\` | ${op.permiso ? `\`${op.permiso}\`` : '—'} | ${celdas.join(' | ')} |`,
    );
  }
  if (sinFila.length > 0) {
    lineas.push('', 'Permisos sin fila en la matriz (†):');
    for (const permiso of sinFila) lineas.push(`- \`${permiso}\``);
  }
  lineas.push('');
  return lineas.join('\n');
}

/**
 * Parsea la tabla de docs/matriz-endpoints-roles.md (lectura síncrona, para
 * enumerar los casos del test en tiempo de colección). La coherencia entre el
 * documento y el Swagger vivo la verifica documento-coherente.e2e-spec.ts y el
 * test «el documento y el Swagger vivo coinciden» de la matriz.
 */
export function parsearOperacionesDelDocumento(markdown: string): OperacionDescubierta[] {
  const operaciones: OperacionDescubierta[] = [];
  for (const linea of markdown.split('\n')) {
    const coincidencia =
      /^\| `((?:GET|POST|PATCH|PUT|DELETE)) (\/v1[^`]+)` \| `([^`]+)` \| (?:`([^`]+)`|—) \| (.+) \|$/.exec(
        linea.trimEnd(),
      );
    if (!coincidencia) continue;
    const [, metodo, ruta, operationId, permiso, celdas] = coincidencia;
    const primeraCelda = celdas.split('|')[0].trim();
    operaciones.push({
      metodo: metodo.toLowerCase() as OperacionDescubierta['metodo'],
      ruta,
      operationId,
      permiso: permiso ?? null,
      roles: primeraCelda === 'Público' ? ['publico'] : [],
      esStub: esRutaStub(ruta),
      esSoloAutenticado: RUTAS_SOLO_AUTENTICADO.includes(`${metodo.toLowerCase()} ${ruta}`),
    });
  }
  return operaciones;
}
