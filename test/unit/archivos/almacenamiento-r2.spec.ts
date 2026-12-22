import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { Readable } from 'node:stream';
import {
  AlmacenamientoR2Driver,
  resolverEndpointR2,
} from '../../../src/modules/archivos/services/almacenamiento/almacenamiento-r2.driver';

jest.mock('@aws-sdk/client-s3', () => {
  const real = jest.requireActual('@aws-sdk/client-s3');
  return { ...real, S3Client: jest.fn() };
});

type ComportamientoS3 = (command: unknown) => Promise<unknown>;

class EnviadorS3Falso {
  readonly comandos: unknown[] = [];

  constructor(private readonly comportamiento?: ComportamientoS3) {}

  async send(command: unknown): Promise<unknown> {
    this.comandos.push(command);
    if (this.comportamiento) return this.comportamiento(command);
    return {};
  }
}

function crearDriver(comportamiento?: ComportamientoS3) {
  const enviador = new EnviadorS3Falso(comportamiento);
  const driver = new AlmacenamientoR2Driver({
    bucket: 'bucket-ficticio',
    endpoint: 'https://r2.ejemplo.invalid',
    accessKeyId: 'clave-ficticia',
    secretAccessKey: 'secreto-ficticio',
    cliente: enviador,
  });
  return { driver, enviador };
}

async function leerStream(stream: Readable): Promise<Buffer> {
  const partes: Buffer[] = [];
  for await (const parte of stream) {
    partes.push(Buffer.isBuffer(parte) ? parte : Buffer.from(parte));
  }
  return Buffer.concat(partes);
}

describe('AlmacenamientoR2Driver', () => {
  const clave = 'tenant-ficticio/documentos/legajo/2026/12/archivo-ficticio.pdf';

  it('sube con bucket, clave, ContentType e IfNoneMatch correctos', async () => {
    const { driver, enviador } = crearDriver();
    const contenido = Buffer.from('pdf ficticio');

    await driver.guardar(contenido, clave, 'application/pdf');

    expect(enviador.comandos).toHaveLength(1);
    const comando = enviador.comandos[0];
    expect(comando).toBeInstanceOf(PutObjectCommand);
    expect((comando as PutObjectCommand).input).toMatchObject({
      Bucket: 'bucket-ficticio',
      Key: clave,
      Body: contenido,
      ContentType: 'application/pdf',
      IfNoneMatch: '*',
    });
  });

  it('configura el cliente real con region auto, endpoint y credenciales sin exponerlas', async () => {
    const constructorS3 = S3Client as unknown as jest.Mock;
    const send = jest.fn(async () => ({}));
    constructorS3.mockReset();
    constructorS3.mockImplementation(() => ({ send }));
    const driver = new AlmacenamientoR2Driver({
      bucket: 'bucket-ficticio',
      endpoint: 'https://r2.ejemplo.invalid',
      accessKeyId: 'clave-ficticia',
      secretAccessKey: 'secreto-ficticio',
    });

    await driver.guardar(Buffer.from('x'), clave, 'text/plain');

    expect(constructorS3).toHaveBeenCalledTimes(1);
    expect(constructorS3).toHaveBeenCalledWith({
      region: 'auto',
      endpoint: 'https://r2.ejemplo.invalid',
      credentials: {
        accessKeyId: 'clave-ficticia',
        secretAccessKey: 'secreto-ficticio',
      },
    });
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('descarga en streaming después de verificar existencia', async () => {
    const contenido = Buffer.from('contenido remoto ficticio');
    const { driver, enviador } = crearDriver(async (command) => {
      if (command instanceof GetObjectCommand) return { Body: Readable.from([contenido]) };
      return {};
    });

    const stream = await driver.abrir(clave);
    await expect(leerStream(stream)).resolves.toEqual(contenido);

    expect(enviador.comandos[0]).toBeInstanceOf(HeadObjectCommand);
    expect(enviador.comandos[1]).toBeInstanceOf(GetObjectCommand);
    for (const comando of enviador.comandos) {
      expect((comando as HeadObjectCommand).input).toMatchObject({
        Bucket: 'bucket-ficticio',
        Key: clave,
      });
    }
  });

  it('NotFound en HeadObject se traduce a NO_ENCONTRADO antes de abrir el stream', async () => {
    const error = Object.assign(new Error('no encontrado'), {
      name: 'NotFound',
      $metadata: { httpStatusCode: 404 },
    });
    const { driver, enviador } = crearDriver(async (command) => {
      if (command instanceof HeadObjectCommand) throw error;
      return {};
    });

    await expect(driver.abrir(clave)).rejects.toMatchObject({ codigo: 'NO_ENCONTRADO' });
    expect(enviador.comandos).toHaveLength(1);
    expect(enviador.comandos[0]).toBeInstanceOf(HeadObjectCommand);
  });

  it('NoSuchKey en GetObject también se traduce a NO_ENCONTRADO', async () => {
    const error = Object.assign(new Error('no encontrado'), { name: 'NoSuchKey' });
    const { driver } = crearDriver(async (command) => {
      if (command instanceof GetObjectCommand) throw error;
      return {};
    });

    await expect(driver.abrir(clave)).rejects.toMatchObject({ codigo: 'NO_ENCONTRADO' });
  });

  it('elimina la clave del bucket para el rollback de una subida', async () => {
    const { driver, enviador } = crearDriver();

    await driver.eliminar(clave);

    expect(enviador.comandos).toHaveLength(1);
    const comando = enviador.comandos[0];
    expect(comando).toBeInstanceOf(DeleteObjectCommand);
    expect((comando as DeleteObjectCommand).input).toEqual({
      Bucket: 'bucket-ficticio',
      Key: clave,
    });
  });

  it.each([
    '../fuera.txt',
    '/absoluta.txt',
    'tenant/../fuera.txt',
    'tenant//archivo.txt',
    'tenant\\archivo.txt',
    'C:archivo.txt',
  ])('rechaza la clave inválida %s antes de llamar a S3', async (ruta) => {
    const { driver, enviador } = crearDriver();
    await expect(driver.guardar(Buffer.from('x'), ruta, 'text/plain')).rejects.toMatchObject({
      codigo: 'SOLICITUD_INVALIDA',
    });
    await expect(driver.abrir(ruta)).rejects.toMatchObject({ codigo: 'SOLICITUD_INVALIDA' });
    await expect(driver.eliminar(ruta)).rejects.toMatchObject({ codigo: 'SOLICITUD_INVALIDA' });
    expect(enviador.comandos).toHaveLength(0);
  });

  it('deriva el endpoint de R2_ACCOUNT_ID', () => {
    expect(resolverEndpointR2({ r2AccountId: 'cuenta-ficticia' })).toBe(
      'https://cuenta-ficticia.r2.cloudflarestorage.com',
    );
  });

  it('R2_ENDPOINT explícito tiene prioridad sobre R2_ACCOUNT_ID', () => {
    expect(
      resolverEndpointR2({
        r2AccountId: 'cuenta-ficticia',
        r2Endpoint: 'https://endpoint-ficticio.ejemplo.invalid',
      }),
    ).toBe('https://endpoint-ficticio.ejemplo.invalid');
  });
});
