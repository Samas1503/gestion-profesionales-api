import type { Readable } from 'node:stream';

export const DRIVER_ALMACENAMIENTO_ARCHIVOS = Symbol('DRIVER_ALMACENAMIENTO_ARCHIVOS');

export interface DriverAlmacenamientoArchivos {
  guardar(buffer: Buffer, rutaRelativa: string, mimeType: string): Promise<void>;
  abrir(rutaRelativa: string): Promise<Readable>;
  eliminar(rutaRelativa: string): Promise<void>;
}
