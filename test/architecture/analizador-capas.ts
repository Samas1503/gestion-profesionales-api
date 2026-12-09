/**
 * Analizador estático de las reglas de arquitectura en capas (RN-0.1 a RN-0.5,
 * RN-0.9 y ADR 0007). Lee los imports con regex simples, sin dependencias nuevas.
 * Lo comparten `capas.spec.ts` (que recorre src/) y `eslint-capas.spec.ts`
 * (que verifica los fixtures de ejemplo).
 */

export interface Violacion {
  archivo: string;
  regla: string;
  linea: number;
  mensaje: string;
}

export interface Importacion {
  origen: string;
  linea: number;
  clausula: string;
}

const NOMBRES_HTTP_PROHIBIDOS_EN_SERVICES = [
  'HttpException',
  'BadRequestException',
  'NotFoundException',
  'ForbiddenException',
  'UnauthorizedException',
  'ConflictException',
];

function lineaDe(contenido: string, indice: number): number {
  let linea = 1;
  for (let i = 0; i < indice; i += 1) {
    if (contenido[i] === '\n') linea += 1;
  }
  return linea;
}

/** Extrae las importaciones estáticas de un archivo TypeScript con regex simple. */
export function extraerImportaciones(contenido: string): Importacion[] {
  const importaciones: Importacion[] = [];
  // import ... from 'origen' (la cláusula no tiene ';' adentro en la práctica)
  const conFrom = /import\s+(?:type\s+)?([^;]*?)\s+from\s*['"]([^'"]+)['"]/g;
  let coincidencia: RegExpExecArray | null;
  while ((coincidencia = conFrom.exec(contenido)) !== null) {
    importaciones.push({
      origen: coincidencia[2],
      clausula: coincidencia[1],
      linea: lineaDe(contenido, coincidencia.index),
    });
  }
  // import 'origen' (efecto lateral)
  const deEfecto = /import\s*['"]([^'"]+)['"]/g;
  while ((coincidencia = deEfecto.exec(contenido)) !== null) {
    importaciones.push({
      origen: coincidencia[1],
      clausula: '',
      linea: lineaDe(contenido, coincidencia.index),
    });
  }
  return importaciones;
}

function segmentos(ruta: string): string[] {
  return ruta.split('/').filter(Boolean);
}

function importaSegmento(origen: string, segmento: string): boolean {
  return segmentos(origen).includes(segmento);
}

function esRutaDe(ruta: string, capa: string): boolean {
  return ruta.startsWith('src/modules/') && ruta.includes(`/${capa}/`);
}

function nombresImportados(clausula: string): string[] {
  const nombres: string[] = [];
  const entreLlaves = /\{([^}]*)\}/.exec(clausula);
  if (!entreLlaves) return nombres;
  for (const parte of entreLlaves[1].split(',')) {
    const limpio = parte.trim().replace(/^type\s+/, '');
    if (!limpio) continue;
    // "X as Y" importa el nombre X
    nombres.push(limpio.split(/\s+as\s+/)[0].trim());
  }
  return nombres;
}

function violacion(archivo: string, regla: string, linea: number, mensaje: string): Violacion {
  return { archivo, regla, linea, mensaje };
}

/** Verifica las reglas de imports por capa para un archivo dentro de src/modules. */
export function analizarImportacionesPorCapa(archivo: string, contenido: string): Violacion[] {
  const violaciones: Violacion[] = [];
  const importaciones = extraerImportaciones(contenido);
  const esController = esRutaDe(archivo, 'controllers');
  const esService = esRutaDe(archivo, 'services');
  const esRepository = esRutaDe(archivo, 'repositories');

  for (const imp of importaciones) {
    const esDriverSql = ['@electric-sql/pglite', 'pg', 'kysely'].includes(imp.origen);

    if (esController) {
      if (importaSegmento(imp.origen, 'repositories')) {
        violaciones.push(
          violacion(
            archivo,
            'RN-0.2',
            imp.linea,
            `Un controller no puede importar repositories ("${imp.origen}"): recibe un DTO validado y llama al service.`,
          ),
        );
      }
      if (importaSegmento(imp.origen, 'database')) {
        violaciones.push(
          violacion(
            archivo,
            'RN-0.2',
            imp.linea,
            `Un controller no puede importar src/database ("${imp.origen}"): las transacciones las abre el service.`,
          ),
        );
      }
      if (esDriverSql) {
        violaciones.push(
          violacion(
            archivo,
            'RN-0.2',
            imp.linea,
            `Un controller no puede importar "${imp.origen}": el acceso a datos es solo del repository.`,
          ),
        );
      }
    }

    if (esService) {
      if (imp.origen === '@nestjs/common') {
        const prohibidos = nombresImportados(imp.clausula).filter((nombre) =>
          NOMBRES_HTTP_PROHIBIDOS_EN_SERVICES.includes(nombre),
        );
        if (prohibidos.length > 0) {
          violaciones.push(
            violacion(
              archivo,
              'RN-0.3',
              imp.linea,
              `Un service no lanza ${prohibidos.join(', ')}: lanza ErrorDeDominio y el filtro HTTP la traduce.`,
            ),
          );
        }
      }
      if (imp.origen === 'express' || esDriverSql) {
        violaciones.push(
          violacion(
            archivo,
            'RN-0.3',
            imp.linea,
            `Un service no puede importar "${imp.origen}": es independiente del transporte y recibe trx.`,
          ),
        );
      }
      if (importaSegmento(imp.origen, 'controllers')) {
        violaciones.push(
          violacion(
            archivo,
            'RN-0.3',
            imp.linea,
            `Un service no puede importar controllers ("${imp.origen}"): la dependencia va del controller hacia el service.`,
          ),
        );
      }
    }

    if (esRepository) {
      if (importaSegmento(imp.origen, 'controllers') || importaSegmento(imp.origen, 'services')) {
        violaciones.push(
          violacion(
            archivo,
            'RN-0.4',
            imp.linea,
            `Un repository no puede importar "${imp.origen}": la dependencia va hacia abajo en las capas.`,
          ),
        );
      }
    }

    // PGlite solo en los drivers de base de datos, en todo src/.
    if (imp.origen === '@electric-sql/pglite' && !archivo.startsWith('src/database/drivers/')) {
      violaciones.push(
        violacion(
          archivo,
          'RN-0.14',
          imp.linea,
          'PGlite solo puede importarse dentro de src/database/drivers/.',
        ),
      );
    }
  }

  return violaciones;
}

/** Reglas de texto que aplican a todo src/ (RN-0.5, RN-0.9, borrado lógico). */
export function analizarReglasTransversales(archivo: string, contenido: string): Violacion[] {
  const violaciones: Violacion[] = [];

  const setConfigNoLocal = /set_config\s*\([^)]*,\s*false\s*\)/g;
  let coincidencia: RegExpExecArray | null;
  while ((coincidencia = setConfigNoLocal.exec(contenido)) !== null) {
    violaciones.push(
      violacion(
        archivo,
        'RN-0.9',
        lineaDe(contenido, coincidencia.index),
        'set_config con el tercer argumento en false queda fuera de la transacción y contamina el pool: debe ser local (true).',
      ),
    );
  }

  const scopeRequest = /Scope\.REQUEST\b/g;
  while ((coincidencia = scopeRequest.exec(contenido)) !== null) {
    violaciones.push(
      violacion(
        archivo,
        'RN-0.5',
        lineaDe(contenido, coincidencia.index),
        'Scope.REQUEST está prohibido: los providers son singleton y el contexto viaja por AsyncLocalStorage.',
      ),
    );
  }

  const verEliminados = /verEliminados\s*:\s*true/g;
  const permitido =
    archivo.startsWith('src/database/') ||
    (archivo.startsWith('src/modules/') && archivo.includes('/services/'));
  while ((coincidencia = verEliminados.exec(contenido)) !== null) {
    if (!permitido) {
      violaciones.push(
        violacion(
          archivo,
          'borrado-logico',
          lineaDe(contenido, coincidencia.index),
          'verEliminados: true solo puede aparecer en services y en src/database: borrar y restaurar son decisiones del caso de uso.',
        ),
      );
    }
  }

  return violaciones;
}

const DECORADORES_HANDLER = /^\s*@(Get|Post|Patch|Put|Delete)\s*\(/;
const DECORADORES_ACCESO = /@(Publico|SoloAutenticado|RequierePermiso|Roles)\s*\(/;

function balanceParentesis(linea: string): number {
  let balance = 0;
  for (const caracter of linea) {
    if (caracter === '(') balance += 1;
    if (caracter === ')') balance -= 1;
  }
  return balance;
}

/**
 * Sube desde una línea juntando el bloque contiguo de decoradores.
 * Se detiene en líneas en blanco o que cierran código (`{`, `}`, `;`),
 * lo que también cubre decoradores multilínea (terminan en `,` o `)`).
 */
function bloqueHaciaArriba(lineas: string[], desde: number): string {
  const partes: string[] = [];
  for (let i = desde; i >= 0; i -= 1) {
    const linea = lineas[i].trim();
    if (linea === '') break;
    // Una línea que cierra código (fin de método, llave, sentencia) marca el
    // límite del bloque; las continuaciones de decoradores terminan en `)`, `,`
    // o texto, así que se incluyen.
    if (/[{;}]$/.test(linea) && !linea.startsWith('@')) break;
    partes.unshift(linea);
  }
  return partes.join('\n');
}

/**
 * Baja desde el decorador del método juntando los decoradores apilados debajo
 * (en este codebase `@Get()` suele ir primero y `@RequierePermiso` debajo).
 * Se detiene en la firma del método, en líneas en blanco o en código.
 */
function bloqueHaciaAbajo(lineas: string[], desde: number): string {
  const partes: string[] = [];
  let pendientes = 0;
  for (let i = desde; i < lineas.length; i += 1) {
    const linea = lineas[i].trim();
    if (linea === '') break;
    const esContinuacion = pendientes > 0;
    if (!esContinuacion && !linea.startsWith('@')) break;
    partes.push(linea);
    pendientes += balanceParentesis(linea);
  }
  return partes.join('\n');
}

/**
 * Deny by default visible: cada handler con @Get/@Post/@Patch/@Put/@Delete
 * tiene @Publico(), @SoloAutenticado(), @RequierePermiso(...) o @Roles(...)
 * en el método o en la clase.
 */
export function analizarHandlersDeController(archivo: string, contenido: string): Violacion[] {
  const violaciones: Violacion[] = [];
  if (!esRutaDe(archivo, 'controllers')) return violaciones;

  const lineas = contenido.split('\n');

  // Decoradores de clase: el bloque que está arriba de la declaración de la clase.
  let decoradoresDeClase = '';
  const indiceClase = lineas.findIndex((linea) =>
    /^\s*(export\s+)?(abstract\s+)?class\s/.test(linea),
  );
  if (indiceClase > 0) {
    decoradoresDeClase = bloqueHaciaArriba(lineas, indiceClase - 1);
  }
  const claseTieneAcceso = DECORADORES_ACCESO.test(decoradoresDeClase);

  lineas.forEach((linea, indice) => {
    if (!DECORADORES_HANDLER.test(linea)) return;
    const bloque = `${bloqueHaciaArriba(lineas, indice)}\n${bloqueHaciaAbajo(lineas, indice)}`;
    if (!DECORADORES_ACCESO.test(bloque) && !claseTieneAcceso) {
      const metodo = /@(Get|Post|Patch|Put|Delete)/.exec(linea)?.[1] ?? 'handler';
      violaciones.push(
        violacion(
          archivo,
          'deny-by-default',
          indice + 1,
          `El handler @${metodo} no declara @Publico(), @SoloAutenticado(), @RequierePermiso(...) ni @Roles(...) en el método ni en la clase: el deny by default tiene que verse en el código.`,
        ),
      );
    }
  });

  return violaciones;
}

/** Un módulo exporta como máximo services: el array exports no admite repositories (RN-0.5). */
export function analizarExportsDeModulo(archivo: string, contenido: string): Violacion[] {
  const violaciones: Violacion[] = [];
  if (!archivo.startsWith('src/modules/') || !archivo.endsWith('.module.ts')) return violaciones;

  const exportsRegex = /exports\s*:\s*\[([^\]]*)\]/g;
  let coincidencia: RegExpExecArray | null;
  while ((coincidencia = exportsRegex.exec(contenido)) !== null) {
    const exportados = coincidencia[1]
      .split(',')
      .map((parte) => parte.trim())
      .filter(Boolean);
    for (const nombre of exportados) {
      if (/repositor(y|io)/i.test(nombre)) {
        violaciones.push(
          violacion(
            archivo,
            'RN-0.5',
            lineaDe(contenido, coincidencia.index),
            `El módulo exporta "${nombre}", un repository: un módulo exporta como máximo su service.`,
          ),
        );
      }
    }
  }
  return violaciones;
}

/** Corre todos los análisis que aplican a un archivo de src/. */
export function analizarArchivo(archivo: string, contenido: string): Violacion[] {
  return [
    ...analizarImportacionesPorCapa(archivo, contenido),
    ...analizarReglasTransversales(archivo, contenido),
    ...analizarHandlersDeController(archivo, contenido),
    ...analizarExportsDeModulo(archivo, contenido),
  ];
}
