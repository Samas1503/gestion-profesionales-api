import * as fs from 'fs';
import * as path from 'path';
import { ESLint } from 'eslint';
import { analizarImportacionesPorCapa } from './analizador-capas';

/**
 * Verifica que las reglas de capas de eslint.config.mjs y el analizador de
 * imports detectan violaciones de ejemplo. Los fixtures viven en
 * test/architecture/fixtures/ (no en src/, para no romper el build) y se
 * lintean con lintText usando un filePath virtual dentro de src/modules/,
 * de modo que apliquen los mismos bloques `files` del config real.
 */

const RAIZ = path.resolve(__dirname, '../..');
const FIXTURES = path.join(__dirname, 'fixtures/modulo-falso');

function leerFixture(...partes: string[]): string {
  return fs.readFileSync(path.join(FIXTURES, ...partes), 'utf8');
}

function erroresDeImports(resultados: ESLint.LintResult[]): string[] {
  return resultados
    .flatMap((resultado) => resultado.messages)
    .filter((mensaje) => mensaje.ruleId === 'no-restricted-imports')
    .map((mensaje) => mensaje.message);
}

describe('reglas ESLint de arquitectura en capas sobre fixtures', () => {
  let eslint: ESLint;

  beforeAll(() => {
    eslint = new ESLint({
      overrideConfigFile: path.join(RAIZ, 'eslint.config.mjs'),
    });
  });

  it('un controller que importa un repository falla con mensaje en español', async () => {
    const codigo = leerFixture('controllers', 'falso.controller.ts');
    const resultados = await eslint.lintText(codigo, {
      filePath: 'src/modules/modulo-falso/controllers/falso.controller.ts',
    });
    const errores = erroresDeImports(resultados);
    expect(errores.length).toBeGreaterThan(0);
    expect(errores.join('\n')).toMatch(/controller no puede importar repositories/);
  });

  it('un service que importa una subclase de HttpException falla con mensaje en español', async () => {
    const codigo = leerFixture('services', 'falso.service.ts');
    const resultados = await eslint.lintText(codigo, {
      filePath: 'src/modules/modulo-falso/services/falso.service.ts',
    });
    const errores = erroresDeImports(resultados);
    expect(errores.length).toBeGreaterThan(0);
    expect(errores.join('\n')).toMatch(/no lanza HttpException/);
  });

  it('el analizador de imports detecta las mismas violaciones de los fixtures', () => {
    const controlador = leerFixture('controllers', 'falso.controller.ts');
    const violacionesController = analizarImportacionesPorCapa(
      'src/modules/modulo-falso/controllers/falso.controller.ts',
      controlador,
    );
    expect(violacionesController.length).toBeGreaterThan(0);
    expect(violacionesController.map((v) => v.regla)).toContain('RN-0.2');

    const service = leerFixture('services', 'falso.service.ts');
    const violacionesService = analizarImportacionesPorCapa(
      'src/modules/modulo-falso/services/falso.service.ts',
      service,
    );
    expect(violacionesService.length).toBeGreaterThan(0);
    expect(violacionesService.map((v) => v.regla)).toContain('RN-0.3');
  });
});
