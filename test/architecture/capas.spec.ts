import * as fs from 'fs';
import * as path from 'path';
import { analizarArchivo, Violacion } from './analizador-capas';

/**
 * Test de arquitectura en capas (RN-0.1 a RN-0.5, RN-0.9, ADR 0007).
 * Recorre src/ y verifica las mismas reglas que eslint.config.mjs más las que
 * no se pueden expresar con no-restricted-imports: set_config local, prohibición
 * de Scope.REQUEST, verEliminados acotado, deny by default visible en handlers
 * y exports de módulos sin repositories.
 */

const RAIZ = path.resolve(__dirname, '../..');

function listarArchivosTs(directorio: string): string[] {
  const archivos: string[] = [];
  for (const entrada of fs.readdirSync(directorio, { withFileTypes: true })) {
    const ruta = path.join(directorio, entrada.name);
    if (entrada.isDirectory()) {
      archivos.push(...listarArchivosTs(ruta));
    } else if (
      entrada.isFile() &&
      entrada.name.endsWith('.ts') &&
      !entrada.name.endsWith('.d.ts')
    ) {
      archivos.push(ruta);
    }
  }
  return archivos;
}

function rutaRelativa(rutaAbsoluta: string): string {
  return path.relative(RAIZ, rutaAbsoluta).split(path.sep).join('/');
}

function formatear(violaciones: Violacion[]): string {
  return violaciones.map((v) => `${v.archivo}:${v.linea} [${v.regla}] ${v.mensaje}`).join('\n');
}

describe('arquitectura en capas (RN-0.1 a RN-0.5, RN-0.9)', () => {
  const archivosSrc = listarArchivosTs(path.join(RAIZ, 'src'));
  const archivosModules = listarArchivosTs(path.join(RAIZ, 'src/modules'));

  it('src/modules existe y tiene archivos', () => {
    expect(archivosModules.length).toBeGreaterThan(0);
  });

  it('ningún archivo de src/ viola las reglas de capas ni las transversales', () => {
    const violaciones: Violacion[] = [];
    for (const rutaAbsoluta of archivosSrc) {
      const archivo = rutaRelativa(rutaAbsoluta);
      const contenido = fs.readFileSync(rutaAbsoluta, 'utf8');
      violaciones.push(...analizarArchivo(archivo, contenido));
    }
    expect(formatear(violaciones)).toBe('');
    expect(violaciones).toEqual([]);
  });
});
