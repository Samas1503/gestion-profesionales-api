import { mkdtemp, readFile, rm, writeFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Readable } from 'node:stream';
import { AlmacenamientoLocalDriver } from '../../../src/modules/archivos/services/almacenamiento/almacenamiento-local.driver';

async function leerStream(stream: Readable): Promise<Buffer> {
  const partes: Buffer[] = [];
  for await (const parte of stream) {
    partes.push(Buffer.isBuffer(parte) ? parte : Buffer.from(parte));
  }
  return Buffer.concat(partes);
}

describe('AlmacenamientoLocalDriver', () => {
  let raiz: string;
  let driver: AlmacenamientoLocalDriver;

  beforeEach(async () => {
    raiz = await mkdtemp(join(tmpdir(), 'almacenamiento-local-'));
    driver = new AlmacenamientoLocalDriver(raiz);
  });

  afterEach(async () => {
    await rm(raiz, { recursive: true, force: true });
  });

  it('guarda sin pisar, abre en streaming y elimina dentro de la raíz', async () => {
    const clave = 'tenant-ficticio/contenidos/curso/2026/12/archivo-ficticio.png';
    const contenido = Buffer.from('contenido ficticio');

    await driver.guardar(contenido, clave, 'image/png');
    await expect(readFile(join(raiz, clave))).resolves.toEqual(contenido);
    await expect(driver.guardar(contenido, clave, 'image/png')).rejects.toMatchObject({
      code: 'EEXIST',
    });

    const stream = await driver.abrir(clave);
    await expect(leerStream(stream)).resolves.toEqual(contenido);

    await driver.eliminar(clave);
    await expect(driver.abrir(clave)).rejects.toMatchObject({ codigo: 'NO_ENCONTRADO' });
  });

  it.each([
    '../fuera.txt',
    '/absoluta.txt',
    'tenant/../fuera.txt',
    'tenant//archivo.txt',
    'tenant\\archivo.txt',
    'C:archivo.txt',
  ])('rechaza la ruta inválida %s', async (ruta) => {
    await expect(driver.guardar(Buffer.from('x'), ruta, 'text/plain')).rejects.toMatchObject({
      codigo: 'SOLICITUD_INVALIDA',
    });
    await expect(driver.abrir(ruta)).rejects.toMatchObject({ codigo: 'SOLICITUD_INVALIDA' });
    await expect(driver.eliminar(ruta)).rejects.toMatchObject({ codigo: 'SOLICITUD_INVALIDA' });
  });

  it('un archivo inexistente responde con NO_ENCONTRADO antes de crear el stream', async () => {
    await expect(driver.abrir('tenant/faltante/2026/12/no-existe.txt')).rejects.toMatchObject({
      codigo: 'NO_ENCONTRADO',
    });
  });

  it('una ruta que es directorio no se expone como archivo', async () => {
    const relativa = 'tenant/directorio/2026/12';
    await mkdir(join(raiz, relativa), { recursive: true });
    await expect(driver.abrir(relativa)).rejects.toMatchObject({ codigo: 'NO_ENCONTRADO' });
  });

  it('eliminar conserva la semántica de error del filesystem para el rollback silenciado', async () => {
    await expect(driver.eliminar('tenant/faltante/2026/12/no-existe.txt')).rejects.toMatchObject({
      code: 'ENOENT',
    });
  });

  it('no depende de rutas escritas previamente fuera de la raíz', async () => {
    const fuera = join(tmpdir(), `fuera-${process.pid}-${Date.now()}.txt`);
    await writeFile(fuera, 'no debe leerse');
    try {
      await expect(driver.abrir('../fuera.txt')).rejects.toMatchObject({
        codigo: 'SOLICITUD_INVALIDA',
      });
    } finally {
      await rm(fuera, { force: true });
    }
  });
});
