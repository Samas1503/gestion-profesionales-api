import { execFileSync } from 'node:child_process';
import { isAbsolute, resolve, sep } from 'node:path';

export class ErrorDeRuta extends Error {}

/**
 * D11: el importador solo acepta rutas FUERA del repositorio o dentro de
 * `<repo>/data-local/` (carpeta ignorada por git). Cualquier otra ruta dentro
 * del repo se rechaza. La verificación de data-local usa `git check-ignore`
 * para confirmar que la carpeta sigue ignorada.
 */
export function validarRutaImportador(ruta: string, raizRepo: string): string {
  const absoluta = isAbsolute(ruta) ? ruta : resolve(raizRepo, ruta);
  const raiz = resolve(raizRepo);
  if (!absoluta.startsWith(raiz + sep) && absoluta !== raiz) {
    // Fuera del repo: permitida.
    return absoluta;
  }
  const dentroDataLocal = absoluta.startsWith(resolve(raiz, 'data-local') + sep);
  if (!dentroDataLocal) {
    throw new ErrorDeRuta(
      'Ruta dentro del repositorio fuera de data-local/: por D11 las planillas y reportes ' +
        'van fuera del repo o en data-local/ (ignorada por git)',
    );
  }
  try {
    execFileSync('git', ['check-ignore', '-q', absoluta], { cwd: raiz, stdio: 'pipe' });
  } catch {
    throw new ErrorDeRuta(
      'La ruta está en data-local/ pero git no la reporta como ignorada; ' +
        'revisá el .gitignore antes de correr el importador',
    );
  }
  return absoluta;
}
