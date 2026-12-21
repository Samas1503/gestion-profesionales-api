import { readFile } from 'node:fs/promises';
import { CampoDestino, esCampoDestinoValido, ESTADOS_HABILITACION, Mapeo } from './tipos-mapeo';

export class ErrorDeMapeo extends Error {}

/**
 * Lee y valida el JSON de mapeo. Cualquier campo destino inexistente,
 * separador inválido o valor de estado fuera del enum se rechaza acá,
 * ANTES de leer el CSV (así un error de tipeo no sale recién a mitad de corrida).
 */
export function validarMapeo(crudo: unknown): Mapeo {
  if (typeof crudo !== 'object' || crudo === null) {
    throw new ErrorDeMapeo('El archivo de mapeo no es un objeto JSON');
  }
  const entrada = crudo as Record<string, unknown>;
  if (entrada.separador !== undefined && entrada.separador !== ',' && entrada.separador !== ';') {
    throw new ErrorDeMapeo('El separador del mapeo debe ser "," o ";"');
  }
  if (typeof entrada.columnas !== 'object' || entrada.columnas === null) {
    throw new ErrorDeMapeo('El mapeo necesita la clave "columnas" con un objeto');
  }
  const columnas: Record<string, CampoDestino> = {};
  const invalidos: string[] = [];
  for (const [encabezado, destino] of Object.entries(entrada.columnas as Record<string, unknown>)) {
    if (!esCampoDestinoValido(destino)) {
      invalidos.push(encabezado);
      continue;
    }
    columnas[encabezado] = destino;
  }
  if (invalidos.length > 0) {
    // El mensaje nombra encabezados y valores destino, nunca datos de filas.
    throw new ErrorDeMapeo(
      `Campos destino inexistentes en el mapeo para los encabezados: ${invalidos.join(', ')}`,
    );
  }
  const resultado: Mapeo = { columnas };
  if (entrada.separador) resultado.separador = entrada.separador as ',' | ';';
  if (entrada.valoresEstado !== undefined) {
    if (typeof entrada.valoresEstado !== 'object' || entrada.valoresEstado === null) {
      throw new ErrorDeMapeo('"valoresEstado" debe ser un objeto');
    }
    const valores: Record<string, (typeof ESTADOS_HABILITACION)[number]> = {};
    for (const [crudoValor, destino] of Object.entries(
      entrada.valoresEstado as Record<string, unknown>,
    )) {
      if (
        typeof destino !== 'string' ||
        !(ESTADOS_HABILITACION as readonly string[]).includes(destino)
      ) {
        throw new ErrorDeMapeo(
          `valorEstado "${crudoValor}" no traduce a habilitado, no_habilitado ni pendiente`,
        );
      }
      valores[crudoValor] = destino as (typeof ESTADOS_HABILITACION)[number];
    }
    resultado.valoresEstado = valores;
  }
  return resultado;
}

export async function cargarMapeo(ruta: string): Promise<Mapeo> {
  let contenido: string;
  try {
    contenido = await readFile(ruta, 'utf8');
  } catch {
    throw new ErrorDeMapeo('No se pudo leer el archivo de mapeo');
  }
  let crudo: unknown;
  try {
    crudo = JSON.parse(contenido);
  } catch {
    throw new ErrorDeMapeo('El archivo de mapeo no es JSON válido');
  }
  return validarMapeo(crudo);
}
