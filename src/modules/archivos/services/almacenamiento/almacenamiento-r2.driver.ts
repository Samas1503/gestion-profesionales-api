import { Readable } from 'node:stream';
import { ErrorDeDominio } from '../../../../common/errors/error-de-dominio';
import { DriverAlmacenamientoArchivos } from './driver-almacenamiento-archivos';
import { validarRutaRelativaArchivo } from './ruta-archivo';

type EnviadorS3 = {
  send(command: unknown): Promise<unknown>;
};

export type OpcionesAlmacenamientoR2 = {
  bucket: string;
  endpoint: string;
  accessKeyId: string;
  secretAccessKey: string;
  cliente?: EnviadorS3;
};

export function resolverEndpointR2(opciones: {
  r2AccountId?: string;
  r2Endpoint?: string;
}): string {
  if (opciones.r2Endpoint) return opciones.r2Endpoint;
  return `https://${opciones.r2AccountId}.r2.cloudflarestorage.com`;
}

function esNoEncontradoS3(error: unknown): boolean {
  const e = error as { name?: string; $metadata?: { httpStatusCode?: number } } | undefined;
  return (
    e?.$metadata?.httpStatusCode === 404 ||
    e?.name === 'NoSuchKey' ||
    e?.name === 'NotFound' ||
    e?.name === 'NotFoundException'
  );
}

type SdkS3 = typeof import('@aws-sdk/client-s3');

export class AlmacenamientoR2Driver implements DriverAlmacenamientoArchivos {
  private readonly clienteInyectado?: EnviadorS3;
  private readonly bucket: string;
  private readonly endpoint: string;
  private readonly accessKeyId: string;
  private readonly secretAccessKey: string;
  private sdk?: Promise<SdkS3>;
  private cliente?: Promise<EnviadorS3>;

  constructor(opciones: OpcionesAlmacenamientoR2) {
    this.bucket = opciones.bucket;
    this.endpoint = opciones.endpoint;
    this.accessKeyId = opciones.accessKeyId;
    this.secretAccessKey = opciones.secretAccessKey;
    this.clienteInyectado = opciones.cliente;
  }

  private cargarSdk(): Promise<SdkS3> {
    this.sdk ??= import('@aws-sdk/client-s3');
    return this.sdk;
  }

  private obtenerCliente(): Promise<EnviadorS3> {
    if (this.clienteInyectado) return Promise.resolve(this.clienteInyectado);
    this.cliente ??= this.cargarSdk().then(
      ({ S3Client }) =>
        new S3Client({
          region: 'auto',
          endpoint: this.endpoint,
          credentials: {
            accessKeyId: this.accessKeyId,
            secretAccessKey: this.secretAccessKey,
          },
        }) as unknown as EnviadorS3,
    );
    return this.cliente;
  }

  private async contextoS3(): Promise<{ sdk: SdkS3; cliente: EnviadorS3 }> {
    const [sdk, cliente] = await Promise.all([this.cargarSdk(), this.obtenerCliente()]);
    return { sdk, cliente };
  }

  async guardar(buffer: Buffer, rutaRelativa: string, mimeType: string): Promise<void> {
    validarRutaRelativaArchivo(rutaRelativa);
    const { sdk, cliente } = await this.contextoS3();
    await cliente.send(
      new sdk.PutObjectCommand({
        Bucket: this.bucket,
        Key: rutaRelativa,
        Body: buffer,
        ContentType: mimeType,
        IfNoneMatch: '*',
      }),
    );
  }

  async abrir(rutaRelativa: string): Promise<Readable> {
    validarRutaRelativaArchivo(rutaRelativa);
    const { sdk, cliente } = await this.contextoS3();
    try {
      await cliente.send(new sdk.HeadObjectCommand({ Bucket: this.bucket, Key: rutaRelativa }));
    } catch (error) {
      if (esNoEncontradoS3(error)) throw new ErrorDeDominio('NO_ENCONTRADO');
      throw error;
    }

    let body: unknown;
    try {
      const salida = (await cliente.send(
        new sdk.GetObjectCommand({ Bucket: this.bucket, Key: rutaRelativa }),
      )) as { Body?: unknown };
      body = salida.Body;
    } catch (error) {
      if (esNoEncontradoS3(error)) throw new ErrorDeDominio('NO_ENCONTRADO');
      throw error;
    }
    if (!(body instanceof Readable)) {
      throw new Error('El cliente S3 no devolvió un stream de Node.js');
    }
    return body;
  }

  async eliminar(rutaRelativa: string): Promise<void> {
    validarRutaRelativaArchivo(rutaRelativa);
    const { sdk, cliente } = await this.contextoS3();
    await cliente.send(new sdk.DeleteObjectCommand({ Bucket: this.bucket, Key: rutaRelativa }));
  }
}
