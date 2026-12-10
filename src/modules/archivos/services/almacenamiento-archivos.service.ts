import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createReadStream, type ReadStream } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';
import { Configuracion } from '../../../config/configuracion';
import { ErrorDeDominio } from '../../../common/errors/error-de-dominio';

const EXTENSION_POR_MIME: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'application/pdf': 'pdf',
  'text/plain': 'txt',
  'application/msword': 'doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
};

function segmentoSeguro(valor: string): string {
  const limpio = valor
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  if (!limpio) throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'Contexto de archivo inválido');
  return limpio;
}

@Injectable()
export class AlmacenamientoArchivosService {
  constructor(private readonly config: ConfigService) {}

  private raiz(): string {
    const c = this.config.get<Configuracion>('configuracion') as Configuracion;
    return resolve(c.uploadsDir);
  }

  extensionPara(mimeType: string, nombreOriginal: string): string {
    const porMime = EXTENSION_POR_MIME[mimeType];
    if (porMime) return porMime;
    const cruda = nombreOriginal.split('.').pop()?.toLowerCase() ?? '';
    return /^[a-z0-9]{1,10}$/.test(cruda) ? cruda : 'bin';
  }

  rutaRelativa(e: {
    tenantSlug: string;
    contexto: string;
    archivoId: string;
    extension: string;
    fecha?: Date;
  }): string {
    const fecha = e.fecha ?? new Date();
    const yyyy = String(fecha.getUTCFullYear());
    const mm = String(fecha.getUTCMonth() + 1).padStart(2, '0');
    const contexto = e.contexto.split('/').map(segmentoSeguro).join('/');
    return `${segmentoSeguro(e.tenantSlug)}/${contexto}/${yyyy}/${mm}/${e.archivoId}.${e.extension}`;
  }

  resolverAbsoluta(rutaRelativa: string): string {
    const raiz = this.raiz();
    const absoluta = resolve(raiz, rutaRelativa);
    if (!absoluta.startsWith(`${raiz}${sep}`)) {
      throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'Ruta de archivo inválida');
    }
    return absoluta;
  }

  async guardar(buffer: Buffer, rutaRelativa: string): Promise<void> {
    const absoluta = this.resolverAbsoluta(rutaRelativa);
    await mkdir(dirname(absoluta), { recursive: true });
    await writeFile(absoluta, buffer, { flag: 'wx' });
  }

  abrir(rutaRelativa: string): ReadStream {
    return createReadStream(this.resolverAbsoluta(rutaRelativa));
  }
}
