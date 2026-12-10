import * as fs from 'fs';
import * as path from 'path';

/**
 * ADR 0020 como regla de arquitectura: las tablas operativas de una
 * institución no pueden consultarse como public.<tabla> desde src/. Deben
 * resolverse dentro del schema tenant por search_path o, en los caminos de
 * aprovisionamiento/seed, mediante un nombre validado tenant_<slug_seguro>_<uuid12>.
 */

const RAIZ = path.resolve(__dirname, '../..');
const SRC = path.join(RAIZ, 'src');

const TABLAS_TENANT = [
  'profesionales',
  'profesionales_datos_personales',
  'formaciones',
  'tipos_documento',
  'documentos',
  'credenciales',
  'contenidos',
  'configuracion',
  'idempotencia',
  'validaciones_registro_usuario',
];

function listarArchivosTs(directorio: string): string[] {
  const archivos: string[] = [];
  for (const entrada of fs.readdirSync(directorio, { withFileTypes: true })) {
    const ruta = path.join(directorio, entrada.name);
    if (entrada.isDirectory()) archivos.push(...listarArchivosTs(ruta));
    else if (entrada.isFile() && entrada.name.endsWith('.ts')) archivos.push(ruta);
  }
  return archivos;
}

function relativo(ruta: string): string {
  return path.relative(RAIZ, ruta).split(path.sep).join('/');
}

describe('ADR 0020: separación control plane / schemas tenant', () => {
  it('src/ no referencia tablas operativas tenant como public.<tabla>', () => {
    const prohibido = new RegExp(`\\bpublic\\.(?:${TABLAS_TENANT.join('|')})\\b`, 'i');
    const violaciones: string[] = [];

    for (const archivo of listarArchivosTs(SRC)) {
      const contenido = fs.readFileSync(archivo, 'utf8');
      const lineas = contenido.split('\n');
      lineas.forEach((linea, indice) => {
        if (prohibido.test(linea)) {
          violaciones.push(`${relativo(archivo)}:${indice + 1}: ${linea.trim()}`);
        }
      });
    }

    expect(violaciones).toEqual([]);
  });

  it('la auditoría operativa no puede leerse como public.auditoria', () => {
    const violaciones: string[] = [];
    for (const archivo of listarArchivosTs(SRC)) {
      const contenido = fs.readFileSync(archivo, 'utf8');
      const lineas = contenido.split('\n');
      lineas.forEach((linea, indice) => {
        if (/\bpublic\.auditoria\b/.test(linea)) {
          violaciones.push(`${relativo(archivo)}:${indice + 1}: ${linea.trim()}`);
        }
      });
    }
    expect(violaciones).toEqual([]);
  });
});
