import { createReadStream } from 'node:fs';
import { mkdir, stat, unlink, writeFile } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';
import type { Readable } from 'node:stream';
import { ErrorDeDominio } from '../../../../common/errors/error-de-dominio';
import { DriverAlmacenamientoArchivos } from './driver-almacenamiento-archivos';
import { validarRutaRelativaArchivo } from './ruta-archivo';

function esNoEncontradoFs(error: unknown): boolean {
  const codigo = (error as NodeJS.ErrnoException | undefined)?.code;
  return codigo === 'ENOENT' || codigo === 'ENOTDIR';
}

export class AlmacenamientoLocalDriver implements DriverAlmacenamientoArchivos {
  constructor(private readonly directorioRaiz: string) {}

  resolverAbsoluta(rutaRelativa: string): string {
    validarRutaRelativaArchivo(rutaRelativa);
    const raiz = resolve(this.directorioRaiz);
    const absoluta = resolve(raiz, rutaRelativa);
    if (!absoluta.startsWith(`${raiz}${sep}`)) {
      throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'Ruta de archivo inválida');
    }
    return absoluta;
  }

  async guardar(buffer: Buffer, rutaRelativa: string, _mimeType: string): Promise<void> {
    const absoluta = this.resolverAbsoluta(rutaRelativa);
    await mkdir(dirname(absoluta), { recursive: true });
    await writeFile(absoluta, buffer, { flag: 'wx' });
  }

  async abrir(rutaRelativa: string): Promise<Readable> {
    const absoluta = this.resolverAbsoluta(rutaRelativa);
    try {
      const metadata = await stat(absoluta);
      if (!metadata.isFile()) throw new ErrorDeDominio('NO_ENCONTRADO');
    } catch (error) {
      if (error instanceof ErrorDeDominio) throw error;
      if (esNoEncontradoFs(error)) throw new ErrorDeDominio('NO_ENCONTRADO');
      throw error;
    }
    return createReadStream(absoluta);
  }

  async eliminar(rutaRelativa: string): Promise<void> {
    await unlink(this.resolverAbsoluta(rutaRelativa));
  }
}
