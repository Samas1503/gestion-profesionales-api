import { Inject, Injectable } from '@nestjs/common';
import type { Readable } from 'node:stream';
import { ErrorDeDominio } from '../../../common/errors/error-de-dominio';
import {
  DRIVER_ALMACENAMIENTO_ARCHIVOS,
  DriverAlmacenamientoArchivos,
} from './almacenamiento/driver-almacenamiento-archivos';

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
  constructor(
    @Inject(DRIVER_ALMACENAMIENTO_ARCHIVOS)
    private readonly driver: DriverAlmacenamientoArchivos,
  ) {}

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

  async guardar(buffer: Buffer, rutaRelativa: string, mimeType: string): Promise<void> {
    await this.driver.guardar(buffer, rutaRelativa, mimeType);
  }

  async abrir(rutaRelativa: string): Promise<Readable> {
    return this.driver.abrir(rutaRelativa);
  }

  async eliminar(rutaRelativa: string): Promise<void> {
    await this.driver.eliminar(rutaRelativa);
  }
}
