import './entorno-de-prueba';
// WI-H está integrando Scalar en src/docs/documentacion.ts: su dependencia
// @scalar/client-side-rendering es ESM puro y jest (commonjs) no la puede
// cargar. La documentación no interviene en estos tests: se reemplaza el
// paquete por un passthrough para poder levantar la app de prueba.
jest.mock('@scalar/nestjs-api-reference', () => ({
  apiReference: () => (_req: unknown, _res: unknown, next: () => void) => next(),
}));
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { generarMarkdown } from './generar-documento';
import { crearEntornoMatriz } from './util-matriz';

/**
 * Coherencia del documento estático docs/matriz-endpoints-roles.md con lo que
 * genera la función a partir del documento Swagger y la MATRIZ (WI-R): un
 * endpoint nuevo cambia la salida y rompe este test hasta regenerar el doc.
 *
 * Regeneración (script docs:endpoints, pedido al integrador):
 *   REGENERAR_DOCS=1 npx jest test/e2e/matriz-roles/documento-coherente --runInBand
 */
describe('documento matriz-endpoints-roles.md', () => {
  it('coincide con lo que genera la función a partir del Swagger y la MATRIZ', async () => {
    const entorno = await crearEntornoMatriz();
    try {
      const generado = generarMarkdown(entorno.operaciones);
      const rutaDoc = join(__dirname, '../../../docs/matriz-endpoints-roles.md');
      if (process.env.REGENERAR_DOCS === '1') {
        writeFileSync(rutaDoc, generado, 'utf8');
        return;
      }
      let actual = '';
      try {
        actual = readFileSync(rutaDoc, 'utf8');
      } catch {
        // Se informa abajo como diferencia.
      }
      expect(actual).toBe(generado);
    } finally {
      await entorno.cerrar();
    }
  }, 120000);
});
