// Parser CSV propio, sin dependencias. Sigue RFC 4180: campos entre comillas
// dobles, comillas escapadas por duplicación (""), separador configurable
// (',' o ';') y BOM UTF-8 al inicio. Los saltos de línea dentro de un campo
// con comillas se conservan.

export type SeparadorCsv = ',' | ';';

export function parsearCsv(contenido: string, separador: SeparadorCsv = ','): string[][] {
  let texto = contenido;
  if (texto.charCodeAt(0) === 0xfeff) texto = texto.slice(1);

  const filas: string[][] = [];
  let fila: string[] = [];
  let campo = '';
  let enComillas = false;
  let campoIniciado = false;

  const cerrarCampo = () => {
    fila.push(campo);
    campo = '';
    campoIniciado = false;
  };
  const cerrarFila = () => {
    cerrarCampo();
    filas.push(fila);
    fila = [];
  };

  let i = 0;
  while (i < texto.length) {
    const c = texto[i];
    if (enComillas) {
      if (c === '"') {
        if (texto[i + 1] === '"') {
          campo += '"';
          i += 2;
          continue;
        }
        enComillas = false;
        i += 1;
        continue;
      }
      campo += c;
      i += 1;
      continue;
    }
    if (c === '"' && !campoIniciado) {
      enComillas = true;
      campoIniciado = true;
      i += 1;
      continue;
    }
    if (c === separador) {
      cerrarCampo();
      i += 1;
      continue;
    }
    if (c === '\r') {
      // CRLF o CR solo: se trata como fin de línea.
      cerrarFila();
      i += texto[i + 1] === '\n' ? 2 : 1;
      continue;
    }
    if (c === '\n') {
      cerrarFila();
      i += 1;
      continue;
    }
    campo += c;
    campoIniciado = true;
    i += 1;
  }
  // Último campo/fila si el archivo no termina en salto.
  if (campo !== '' || campoIniciado || fila.length > 0) {
    cerrarFila();
  }
  // Se descartan filas completamente vacías (líneas en blanco).
  return filas.filter((f) => !(f.length === 1 && f[0] === ''));
}
