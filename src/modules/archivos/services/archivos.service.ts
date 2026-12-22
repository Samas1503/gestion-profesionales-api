import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, randomUUID } from 'node:crypto';
import type { Readable } from 'node:stream';
import { ErrorDeDominio } from '../../../common/errors/error-de-dominio';
import { contextoRequest, Sesion } from '../../../common/contexto/contexto-request';
import { Configuracion } from '../../../config/configuracion';
import { TransactionRunner } from '../../../database/transaction-runner';
import { Trx } from '../../../database/db-driver';
import { AuditoriaService } from '../../auditoria/auditoria.service';
import { ArchivoEntity, ArchivoMultipart, ContextoArchivo } from '../entities/archivo.entity';
import { ArchivosRepository } from '../repositories/archivos.repository';
import { AlmacenamientoArchivosService } from './almacenamiento-archivos.service';

const MIME_PERMITIDOS = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'application/pdf',
  'text/plain',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);

const CONTEXTOS_PROPIOS = new Set<ContextoArchivo>([
  'profesionales/foto',
  'documentos/legajo',
  'historias-clinicas/imagen',
]);

/** Contextos contenidos/* que exigen un tipo puntual de contenido. */
const TIPO_POR_CONTEXTO_CONTENIDO: Partial<Record<ContextoArchivo, string>> = {
  'contenidos/curso': 'curso',
  'contenidos/evento': 'evento',
};

function efectivo(sesion: Sesion, permiso: string) {
  return sesion.permisos?.find((p) => p.codigo === permiso);
}

function exigirEscritura(sesion: Sesion, contexto: ContextoArchivo, entidadId?: string): void {
  const permiso = efectivo(sesion, 'archivo.crear');
  if (permiso?.alcance === 'si') return;
  if (permiso?.alcance !== 'propio') throw new ErrorDeDominio('SIN_PERMISO');
  if (!CONTEXTOS_PROPIOS.has(contexto)) throw new ErrorDeDominio('SIN_PERMISO');
  if (!sesion.profesionalId || !entidadId || entidadId !== sesion.profesionalId) {
    throw new ErrorDeDominio('SIN_PERMISO');
  }
}

function puedeLeer(sesion: Sesion, archivo: ArchivoEntity): boolean {
  const permiso = efectivo(sesion, 'archivo.leer');
  if (permiso?.alcance === 'si') return true;
  if (permiso?.alcance !== 'propio') return false;
  if (archivo.contexto.startsWith('contenidos/')) return true;
  return Boolean(sesion.profesionalId && archivo.entidadId === sesion.profesionalId);
}

@Injectable()
export class ArchivosService {
  constructor(
    private readonly runner: TransactionRunner,
    private readonly repo: ArchivosRepository,
    private readonly storage: AlmacenamientoArchivosService,
    private readonly auditoria: AuditoriaService,
    private readonly config: ConfigService,
  ) {}

  private limiteBytes(): number {
    return (this.config.get<Configuracion>('configuracion') as Configuracion).uploadsMaxBytes;
  }

  private validarArchivo(
    archivo: ArchivoMultipart | undefined,
  ): asserts archivo is ArchivoMultipart {
    if (!archivo || !archivo.buffer?.length) {
      throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'Debe adjuntar un archivo');
    }
    if (!MIME_PERMITIDOS.has(archivo.mimetype)) {
      throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'Tipo de archivo no permitido');
    }
    if (archivo.size > this.limiteBytes() || archivo.buffer.length > this.limiteBytes()) {
      throw new ErrorDeDominio(
        'SOLICITUD_INVALIDA',
        'El archivo supera el tamaño máximo permitido',
      );
    }
  }

  async subir(
    archivo: ArchivoMultipart | undefined,
    entrada: { contexto: ContextoArchivo; entidadTipo?: string; entidadId?: string },
  ): Promise<ArchivoEntity> {
    this.validarArchivo(archivo);
    if (
      (entrada.entidadTipo && !entrada.entidadId) ||
      (!entrada.entidadTipo && entrada.entidadId)
    ) {
      throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'entidadTipo y entidadId deben venir juntos');
    }
    const sesion = contextoRequest.requerirSesion();
    exigirEscritura(sesion, entrada.contexto, entrada.entidadId);

    const id = randomUUID();
    const extension = this.storage.extensionPara(archivo.mimetype, archivo.originalname);
    const rutaRelativa = this.storage.rutaRelativa({
      tenantSlug: sesion.tenant.slug,
      contexto: entrada.contexto,
      archivoId: id,
      extension,
    });
    const sha256 = createHash('sha256').update(archivo.buffer).digest('hex');
    const nombreOriginal = archivo.originalname.slice(0, 240) || `archivo.${extension}`;

    await this.storage.guardar(archivo.buffer, rutaRelativa, archivo.mimetype);
    try {
      return await this.runner.runEnTenant(async (trx) => {
        if (entrada.entidadTipo === 'contenido' && entrada.entidadId) {
          await this.validarEntidadContenido(trx, entrada.contexto, entrada.entidadId);
        }
        const creado = await this.repo.insertar(trx, {
          id,
          contexto: entrada.contexto,
          entidadTipo: entrada.entidadTipo ?? null,
          entidadId: entrada.entidadId ?? null,
          nombreOriginal,
          mimeType: archivo.mimetype,
          extension,
          tamanoBytes: archivo.buffer.length,
          sha256,
          rutaRelativa,
          subidoPor: sesion.userId,
        });
        await this.auditoria.registrar(trx, {
          accion: 'archivo.crear',
          recursoTipo: 'archivo',
          recursoId: creado.id,
          despues: {
            contexto: creado.contexto,
            entidadTipo: creado.entidadTipo,
            entidadId: creado.entidadId,
            mimeType: creado.mimeType,
            tamanoBytes: creado.tamanoBytes,
            sha256: creado.sha256,
          },
        });
        return creado;
      });
    } catch (error) {
      await this.storage.eliminar(rutaRelativa).catch(() => {});
      throw error;
    }
  }

  /**
   * Con entidadTipo='contenido' el archivo tiene que apuntar a un contenido
   * real del tenant, no eliminado, cuyo tipo coincida con el contexto
   * (curso ↔ contenidos/curso, evento ↔ contenidos/evento). Otros contextos
   * no admiten entidadTipo 'contenido'; contenidos/general queda libre de
   * tipo. La referencia se valida dentro de la trx: RLS aplica al rol que
   * sube (un contenido que no puede ver cuenta como inexistente).
   */
  private async validarEntidadContenido(
    trx: Trx,
    contexto: ContextoArchivo,
    entidadId: string,
  ): Promise<void> {
    if (!contexto.startsWith('contenidos/')) {
      throw new ErrorDeDominio(
        'SOLICITUD_INVALIDA',
        "entidadTipo 'contenido' requiere un contexto contenidos/*",
      );
    }
    const tipo = await this.repo.tipoDeContenido(trx, entidadId);
    if (!tipo) {
      throw new ErrorDeDominio('REFERENCIA_INVALIDA', 'El contenido no existe o está eliminado');
    }
    const esperado = TIPO_POR_CONTEXTO_CONTENIDO[contexto];
    if (esperado && tipo !== esperado) {
      throw new ErrorDeDominio(
        'REFERENCIA_INVALIDA',
        `El contenido es de tipo '${tipo}' y el contexto ${contexto} corresponde a '${esperado}'`,
      );
    }
  }

  async abrir(archivo: ArchivoEntity): Promise<Readable> {
    return this.storage.abrir(archivo.rutaRelativa);
  }

  async obtener(archivoId: string): Promise<ArchivoEntity> {
    const sesion = contextoRequest.requerirSesion();
    const archivo = await this.runner.runEnTenant((trx) => this.repo.buscarPorId(trx, archivoId));
    if (!archivo || !puedeLeer(sesion, archivo)) throw new ErrorDeDominio('NO_ENCONTRADO');
    return archivo;
  }

  async listar(filtros: {
    contexto?: ContextoArchivo;
    entidadTipo?: string;
    entidadId?: string;
    limite: number;
  }): Promise<ArchivoEntity[]> {
    const sesion = contextoRequest.requerirSesion();
    const permiso = efectivo(sesion, 'archivo.leer');
    if (!permiso) throw new ErrorDeDominio('SIN_PERMISO');
    return this.runner.runEnTenant((trx) =>
      this.repo.listar(trx, {
        ...filtros,
        profesionalIdPropio: permiso.alcance === 'propio' ? sesion.profesionalId : null,
      }),
    );
  }
}
