import { readFile, writeFile } from 'node:fs/promises';
import { DbDriverAdministrador, ErrorTenantSinSchema } from '../../database/db-driver';
import { provisionarTenant } from '../../database/provisionamiento/provisionar-tenant';
import { escribirLegajos } from './aplicar';
import { cargarMapeo, ErrorDeMapeo } from './mapeo/cargar-mapeo';
import { parsearCsv } from './csv';
import { agruparPorMatricula, detectarConflictos, fusionarGrupo } from './conciliacion';
import { normalizarFilas } from './filas';
import { ConteosImportacion, RegistroFusionado, ReporteImportacion, Resolucion } from './modelo';
import { ErrorDeRuta, validarRutaImportador } from './rutas';

// Códigos de salida del importador (documentados en la ayuda de importar.ts):
// 0 éxito · 1 error inesperado · 2 argumentos, rutas o mapeo inválidos ·
// 3 resoluciones incompletas o inválidas · 4 tenant inexistente · 5 error de lectura de fuentes
export const SALIDA = {
  exito: 0,
  errorInesperado: 1,
  parametrosInvalidos: 2,
  resolucionesIncompletas: 3,
  tenantInexistente: 4,
  errorLectura: 5,
} as const;

// ADR 0020: el importador necesita el driver administrador porque resuelve el
// tenant en control plane y provisiona su schema antes de escribir.
export type DriverImportador = DbDriverAdministrador;

export type FuenteEntrada = { nombre: string; ruta: string };

export type OpcionesImportacion = {
  driver: DriverImportador;
  tenantSlug: string;
  fuentes: FuenteEntrada[];
  rutaMapeo: string;
  modo: 'simular' | 'aplicar';
  rutaReporte?: string;
  rutaResoluciones?: string;
  raizRepo: string;
  /** Consola inyectable: los tests la capturan para verificar que no hay datos personales. */
  salida: (linea: string) => void;
};

export type ResultadoImportacion = {
  codigo: number;
  reporte?: ReporteImportacion;
};

function conteosVacios(): ConteosImportacion {
  return {
    fuentes: 0,
    filasLeidas: 0,
    filasConError: 0,
    matriculas: 0,
    matriculasConConflicto: 0,
    conflictos: 0,
    legajosInsertados: 0,
    legajosActualizados: 0,
    documentosEscritos: 0,
    tiposDocumentoNuevos: 0,
  };
}

async function escribirReporte(ruta: string | undefined, reporte: ReporteImportacion) {
  if (!ruta) return;
  await writeFile(ruta, JSON.stringify(reporte, null, 2), 'utf8');
}

/** Orquesta una corrida del importador. Nunca loguea valores personales. */
export async function ejecutarImportacion(
  opciones: OpcionesImportacion,
): Promise<ResultadoImportacion> {
  const { salida } = opciones;

  // 1. Rutas (D11): fuera del repo o en data-local/ verificada.
  let rutaMapeo: string;
  const rutasFuentes: { nombre: string; ruta: string }[] = [];
  let rutaReporte: string | undefined;
  let rutaResoluciones: string | undefined;
  try {
    rutaMapeo = validarRutaImportador(opciones.rutaMapeo, opciones.raizRepo);
    for (const fuente of opciones.fuentes) {
      rutasFuentes.push({
        nombre: fuente.nombre,
        ruta: validarRutaImportador(fuente.ruta, opciones.raizRepo),
      });
    }
    if (opciones.rutaReporte) {
      rutaReporte = validarRutaImportador(opciones.rutaReporte, opciones.raizRepo);
    }
    if (opciones.rutaResoluciones) {
      rutaResoluciones = validarRutaImportador(opciones.rutaResoluciones, opciones.raizRepo);
    }
  } catch (error) {
    if (error instanceof ErrorDeRuta) {
      salida(`Error de ruta: ${error.message}`);
      return { codigo: SALIDA.parametrosInvalidos };
    }
    throw error;
  }

  // 2. Mapeo validado ANTES de leer cualquier CSV.
  let mapeo;
  try {
    mapeo = await cargarMapeo(rutaMapeo);
  } catch (error) {
    if (error instanceof ErrorDeMapeo) {
      salida(`Mapeo inválido: ${error.message}`);
      return { codigo: SALIDA.parametrosInvalidos };
    }
    throw error;
  }

  // 3. Tenant por slug (control plane). El schema del data plane se resuelve
  // por schema_nombre/estado_provisionamiento (ADR 0020).
  const tenants = await opciones.driver.consultarComoAdministrador<{
    id: string;
    schema_nombre: string | null;
    estado_provisionamiento: string | null;
  }>(
    'select id, schema_nombre, estado_provisionamiento from public.tenants where slug = $1 and eliminado_en is null',
    [opciones.tenantSlug],
  );
  if (tenants.length === 0) {
    salida('No existe un tenant con ese slug');
    return { codigo: SALIDA.tenantInexistente };
  }
  const tenant = tenants[0];
  const tenantId = tenant.id;
  const tenantProvisionado =
    typeof tenant.schema_nombre === 'string' &&
    tenant.schema_nombre !== '' &&
    tenant.estado_provisionamiento === 'activo';

  // 4. Lectura y normalización de fuentes.
  const separador = mapeo.separador ?? ',';
  const todasLasFilas = [];
  const erroresFilas = [];
  let filasLeidas = 0;
  for (const fuente of rutasFuentes) {
    let contenido: string;
    try {
      contenido = await readFile(fuente.ruta, 'utf8');
    } catch {
      salida(`No se pudo leer una fuente (fuente ${fuente.nombre})`);
      return { codigo: SALIDA.errorLectura };
    }
    const filasCsv = parsearCsv(contenido, separador);
    filasLeidas += Math.max(0, filasCsv.length - 1);
    const { filas, errores } = normalizarFilas(filasCsv, mapeo, fuente.nombre);
    todasLasFilas.push(...filas);
    erroresFilas.push(...errores);
  }

  // 5. Conciliación: detección de contradicciones sin elegir ganadores.
  const grupos = agruparPorMatricula(todasLasFilas);
  const { conflictos, porMatricula } = detectarConflictos(grupos);

  const reporte: ReporteImportacion = {
    modo: opciones.modo,
    generadoEn: new Date().toISOString(),
    conteos: {
      ...conteosVacios(),
      fuentes: rutasFuentes.length,
      filasLeidas,
      filasConError: erroresFilas.length,
      matriculas: grupos.size,
      matriculasConConflicto: porMatricula.size,
      conflictos: conflictos.length,
    },
    conflictos,
    errores: erroresFilas,
  };

  if (opciones.modo === 'simular') {
    await escribirReporte(rutaReporte, reporte);
    salida(`Simulación: ${reporte.conteos.matriculas} matrículas, ${conflictos.length} conflictos`);
    salida(`Filas leídas: ${filasLeidas}; filas con error: ${erroresFilas.length}`);
    if (rutaReporte) salida('Reporte escrito fuera del repositorio');
    return { codigo: SALIDA.exito, reporte };
  }

  // 6. Modo aplicar: exige una resolución por cada conflicto del reporte.
  if (!rutaResoluciones) {
    salida('El modo aplicar exige --resoluciones <ruta>');
    return { codigo: SALIDA.parametrosInvalidos };
  }
  let resoluciones: Record<string, Resolucion>;
  try {
    const crudo = JSON.parse(await readFile(rutaResoluciones, 'utf8')) as Record<string, unknown>;
    resoluciones = (crudo.resoluciones ?? crudo) as Record<string, Resolucion>;
  } catch {
    salida('No se pudo leer el archivo de resoluciones');
    return { codigo: SALIDA.parametrosInvalidos };
  }
  const faltantes = conflictos.filter((c) => !resoluciones[c.id]);
  if (faltantes.length > 0) {
    // Solo ids de conflicto: nunca valores en juego.
    salida(
      `Resoluciones incompletas: faltan ${faltantes.length} (${faltantes.map((c) => c.id).join(', ')})`,
    );
    return { codigo: SALIDA.resolucionesIncompletas, reporte };
  }

  const registros: RegistroFusionado[] = [];
  for (const [matricula, filas] of grupos) {
    const fusionado = fusionarGrupo(
      matricula,
      filas,
      porMatricula.get(matricula) ?? [],
      resoluciones,
    );
    if (fusionado) registros.push(fusionado);
  }

  // 7. Una sola transacción con rol de contexto sistema (D22). Si falla,
  // no queda nada escrito.
  //
  // ADR 0020: la escritura exige el schema del tenant activo. Se provisiona
  // antes de escribir (idempotente: crea el schema si falta y aplica las
  // migraciones tenant pendientes); si la provisión falla, la corrida termina
  // claro y sin escribir.
  if (!tenantProvisionado) salida('El tenant no tenía schema activo: se provisiona ahora');
  try {
    await provisionarTenant(opciones.driver, tenantId);
  } catch (error) {
    salida(
      `El tenant existe pero no tiene schema activo y no se pudo provisionar: ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
    return { codigo: SALIDA.errorInesperado };
  }
  let conteosEscritura: Awaited<ReturnType<typeof escribirLegajos>>;
  try {
    conteosEscritura = await escribirLegajos(opciones.driver, tenantId, registros);
  } catch (error) {
    if (error instanceof ErrorTenantSinSchema) {
      // Caso típico: el tenant fue suspendido o quedó sin schema activo entre
      // la validación inicial y la escritura. No es un crash del importador.
      salida('El tenant existe pero no está activo: no se escribió nada');
      return { codigo: SALIDA.errorInesperado };
    }
    throw error;
  }
  reporte.conteos.legajosInsertados = conteosEscritura.legajosInsertados;
  reporte.conteos.legajosActualizados = conteosEscritura.legajosActualizados;
  reporte.conteos.documentosEscritos = conteosEscritura.documentosEscritos;
  reporte.conteos.tiposDocumentoNuevos = conteosEscritura.tiposDocumentoNuevos;
  await escribirReporte(rutaReporte, reporte);
  salida(
    `Aplicada: ${conteosEscritura.legajosInsertados} legajos insertados, ` +
      `${conteosEscritura.legajosActualizados} actualizados, ` +
      `${conteosEscritura.documentosEscritos} documentos escritos`,
  );
  if (rutaReporte) salida('Reporte escrito fuera del repositorio');
  return { codigo: SALIDA.exito, reporte };
}
