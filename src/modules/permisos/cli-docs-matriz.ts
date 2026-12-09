import { writeFile } from 'node:fs/promises';
import { generarDocumentoMatriz } from './generar-documento-matriz';

/** CLI: regenera docs/seguridad/matriz-roles-permisos.md desde la MATRIZ. */
async function main(): Promise<void> {
  const destino = 'docs/seguridad/matriz-roles-permisos.md';
  await writeFile(destino, generarDocumentoMatriz(), 'utf8');
  console.log(`Documento generado en ${destino}`);
}

void main();
