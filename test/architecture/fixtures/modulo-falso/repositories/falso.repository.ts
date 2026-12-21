/**
 * Fixture del test de arquitectura: un repository de ejemplo.
 * No vive en src/ para no romper el build; los tests lo analizan con rutas
 * virtuales como si estuviera en src/modules/modulo-falso/.
 */
export class FalsoRepository {
  async buscar(): Promise<null> {
    return null;
  }
}
