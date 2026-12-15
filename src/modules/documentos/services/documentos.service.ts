import { Injectable } from '@nestjs/common';
import { contextoRequest, Sesion } from '../../../common/contexto/contexto-request';
import { ErrorDeDominio } from '../../../common/errors/error-de-dominio';
import { CursorService } from '../../../common/pagination/cursor.service';
import { Pagina } from '../../../common/pagination/pagina';
import { Trx } from '../../../database/db-driver';
import { TransactionRunner } from '../../../database/transaction-runner';
import { AuditoriaService } from '../../auditoria/auditoria.service';
import {
  DocumentoEntity,
  EstadoDocumento,
  FaltanteProfesionalEntity,
} from '../entities/documento.entity';
import { DocumentosRepository } from '../repositories/documentos.repository';

/** Solo los campos de la lista blanca de auditoría para documento. */
function snapshot(d: DocumentoEntity): Record<string, unknown> {
  return { estado: d.estado, anio: d.anio, tipoDocumentoId: d.tipoDocumento.id };
}

/** Las rutas internas son solo para alcance `si`; el profesional usa /profesionales/yo/documentos. */
function exigirAlcanceSi(sesion: Sesion, permiso: string): void {
  const efectivo = sesion.permisos?.find((p) => p.codigo === permiso);
  if (efectivo?.alcance !== 'si') throw new ErrorDeDominio('SIN_PERMISO');
}

function exigirProfesionalVinculado(sesion: Sesion): string {
  if (!sesion.roles.includes('profesional')) throw new ErrorDeDominio('SIN_PERMISO');
  if (!sesion.profesionalId) throw new ErrorDeDominio('PROFESIONAL_NO_VINCULADO');
  return sesion.profesionalId;
}

function validarMotivo(motivo: string | undefined): string {
  const limpio = motivo?.trim() ?? '';
  if (limpio.length < 2 || limpio.length > 500) {
    throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'motivo debe tener entre 2 y 500 caracteres');
  }
  return limpio;
}

@Injectable()
export class DocumentosService {
  constructor(
    private readonly runner: TransactionRunner,
    private readonly repo: DocumentosRepository,
    private readonly auditoria: AuditoriaService,
    private readonly cursor: CursorService,
  ) {}

  private async exigirArchivoValido(
    trx: Trx,
    tenantId: string,
    profesionalId: string,
    archivoId: string | null | undefined,
  ): Promise<void> {
    if (!archivoId) return;
    if (!(await this.repo.existeArchivoDeLegajo(trx, tenantId, profesionalId, archivoId))) {
      throw new ErrorDeDominio('REFERENCIA_INVALIDA');
    }
  }

  private async insertarPresentacion(
    trx: Trx,
    tenantId: string,
    e: {
      profesionalId: string;
      tipoDocumentoId: string;
      anio?: number;
      presentadoEn?: string;
      archivoId?: string;
    },
  ): Promise<DocumentoEntity> {
    const profesional = await this.repo.existeProfesional(trx, tenantId, e.profesionalId);
    if (!profesional)
      throw new ErrorDeDominio('REFERENCIA_INVALIDA', 'El profesional no existe en el tenant');
    const tipo = await this.repo.existeTipo(trx, tenantId, e.tipoDocumentoId);
    if (!tipo)
      throw new ErrorDeDominio(
        'REFERENCIA_INVALIDA',
        'El tipo de documento no existe en el tenant',
      );
    await this.exigirArchivoValido(trx, tenantId, e.profesionalId, e.archivoId);
    const creado = await this.repo.insertar(trx, tenantId, {
      profesionalId: e.profesionalId,
      tipoDocumentoId: e.tipoDocumentoId,
      anio: e.anio ?? null,
      presentadoEn: e.presentadoEn ?? new Date().toISOString(),
      archivoId: e.archivoId ?? null,
    });
    await this.auditoria.registrar(trx, {
      accion: 'documento.presentar',
      recursoTipo: 'documento',
      recursoId: creado.id,
      despues: snapshot(creado),
    });
    return creado;
  }

  async listar(e: {
    profesionalId?: string;
    tipoDocumentoId?: string;
    estado?: EstadoDocumento;
    anio?: number;
    limite: number;
    cursor?: string;
  }): Promise<Pagina<DocumentoEntity>> {
    const sesion = contextoRequest.requerirSesion();
    exigirAlcanceSi(sesion, 'documento.leer');
    return this.runner.runEnTenant(async (trx) => {
      const decodificado = e.cursor ? this.cursor.decodificar(e.cursor) : null;
      const filas = await this.repo.listar(trx, sesion.tenant.id, {
        profesionalId: e.profesionalId,
        tipoDocumentoId: e.tipoDocumentoId,
        estado: e.estado,
        anio: e.anio,
        cursor: decodificado,
        limite: e.limite + 1,
      });
      const hayMas = filas.length > e.limite;
      const datos = hayMas ? filas.slice(0, e.limite) : filas;
      const ultimo = datos[datos.length - 1];
      return {
        datos,
        siguienteCursor:
          hayMas && ultimo ? this.cursor.codificar(ultimo.creadoEn, ultimo.id) : null,
      };
    });
  }

  async crear(e: {
    profesionalId: string;
    tipoDocumentoId: string;
    anio?: number;
    presentadoEn?: string;
    archivoId?: string;
  }): Promise<DocumentoEntity> {
    const sesion = contextoRequest.requerirSesion();
    exigirAlcanceSi(sesion, 'documento.crear');
    return this.runner.runEnTenant((trx) => this.insertarPresentacion(trx, sesion.tenant.id, e));
  }

  async actualizar(
    documentoId: string,
    cambios: { anio?: number; presentadoEn?: string; archivoId?: string },
  ): Promise<DocumentoEntity> {
    const sesion = contextoRequest.requerirSesion();
    exigirAlcanceSi(sesion, 'documento.actualizar');
    if (Object.values(cambios).every((v) => v === undefined))
      throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'Debe enviar al menos un cambio');
    return this.runner.runEnTenant(async (trx) => {
      const antes = await this.repo.buscarPorId(trx, sesion.tenant.id, documentoId);
      if (!antes) throw new ErrorDeDominio('NO_ENCONTRADO');
      await this.exigirArchivoValido(trx, sesion.tenant.id, antes.profesionalId, cambios.archivoId);
      await this.repo.actualizar(trx, sesion.tenant.id, documentoId, cambios);
      const despues = await this.repo.buscarPorId(trx, sesion.tenant.id, documentoId);
      if (!despues) throw new ErrorDeDominio('NO_ENCONTRADO');
      await this.auditoria.registrar(trx, {
        accion: 'documento.actualizar',
        recursoTipo: 'documento',
        recursoId: documentoId,
        antes: snapshot(antes),
        despues: snapshot(despues),
      });
      return despues;
    });
  }

  async listarPropios(e: { limite: number; cursor?: string }): Promise<Pagina<DocumentoEntity>> {
    const sesion = contextoRequest.requerirSesion();
    const profesionalId = exigirProfesionalVinculado(sesion);
    return this.runner.runEnTenant(async (trx) => {
      const decodificado = e.cursor ? this.cursor.decodificar(e.cursor) : null;
      const filas = await this.repo.listar(trx, sesion.tenant.id, {
        profesionalId,
        cursor: decodificado,
        limite: e.limite + 1,
      });
      const hayMas = filas.length > e.limite;
      const datos = hayMas ? filas.slice(0, e.limite) : filas;
      const ultimo = datos[datos.length - 1];
      return {
        datos,
        siguienteCursor:
          hayMas && ultimo ? this.cursor.codificar(ultimo.creadoEn, ultimo.id) : null,
      };
    });
  }

  async presentarPropio(e: {
    tipoDocumentoId: string;
    anio?: number;
    archivoId?: string;
  }): Promise<DocumentoEntity> {
    const sesion = contextoRequest.requerirSesion();
    const profesionalId = exigirProfesionalVinculado(sesion);
    return this.runner.runEnTenant((trx) =>
      this.insertarPresentacion(trx, sesion.tenant.id, { ...e, profesionalId }),
    );
  }

  async rePresentarPropio(documentoId: string, archivoId: string): Promise<DocumentoEntity> {
    const sesion = contextoRequest.requerirSesion();
    const profesionalId = exigirProfesionalVinculado(sesion);
    return this.runner.runEnTenant(async (trx) => {
      const antes = await this.repo.buscarPorId(trx, sesion.tenant.id, documentoId);
      if (!antes || antes.profesionalId !== profesionalId)
        throw new ErrorDeDominio('NO_ENCONTRADO');
      if (antes.estado !== 'presentado' && antes.estado !== 'observado') {
        throw new ErrorDeDominio('TRANSICION_INVALIDA');
      }
      if (antes.archivoId === archivoId) {
        throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'archivoId debe ser distinto del actual');
      }
      await this.exigirArchivoValido(trx, sesion.tenant.id, profesionalId, archivoId);
      await this.repo.actualizar(trx, sesion.tenant.id, documentoId, {
        estado: 'presentado',
        archivoId,
        presentadoEn: new Date().toISOString(),
      });
      const despues = await this.repo.buscarPorId(trx, sesion.tenant.id, documentoId);
      if (!despues) throw new ErrorDeDominio('NO_ENCONTRADO');
      await this.auditoria.registrar(trx, {
        accion: 'documento.presentar',
        recursoTipo: 'documento',
        recursoId: documentoId,
        antes: snapshot(antes),
        despues: snapshot(despues),
      });
      return despues;
    });
  }

  async revisar(
    documentoId: string,
    accion: 'aprobar' | 'observar' | 'rechazar',
    motivoCrudo?: string,
  ): Promise<DocumentoEntity> {
    const sesion = contextoRequest.requerirSesion();
    const motivo = accion === 'aprobar' ? null : validarMotivo(motivoCrudo);
    return this.runner.runEnTenant(async (trx) => {
      const antes = await this.repo.buscarPorId(trx, sesion.tenant.id, documentoId);
      if (!antes) throw new ErrorDeDominio('NO_ENCONTRADO');
      if (antes.estado !== 'presentado' && antes.estado !== 'aprobado') {
        throw new ErrorDeDominio('TRANSICION_INVALIDA');
      }
      if (accion === 'aprobar' && antes.estado === 'aprobado') return antes;

      const estado: EstadoDocumento =
        accion === 'aprobar' ? 'aprobado' : accion === 'observar' ? 'observado' : 'rechazado';
      await this.repo.actualizar(trx, sesion.tenant.id, documentoId, {
        estado,
        motivoRevision: motivo,
        revisadoEn: new Date().toISOString(),
      });
      const formacionesInvalidadas =
        estado === 'aprobado'
          ? []
          : await this.repo.invalidarFormacionesPorRespaldo(trx, sesion.tenant.id, documentoId);
      const despues = await this.repo.buscarPorId(trx, sesion.tenant.id, documentoId);
      if (!despues) throw new ErrorDeDominio('NO_ENCONTRADO');
      await this.auditoria.registrar(trx, {
        accion: `documento.${accion}`,
        recursoTipo: 'documento',
        recursoId: documentoId,
        detalle: formacionesInvalidadas.length
          ? { formacionesInvalidadas: formacionesInvalidadas.length }
          : {},
        antes: snapshot(antes),
        despues: snapshot(despues),
      });
      return despues;
    });
  }

  async faltantes(e: {
    anio?: number;
    tipoDocumentoId?: string;
    estadoHabilitacion?: string;
    limite: number;
    cursor?: string;
  }): Promise<Pagina<FaltanteProfesionalEntity>> {
    const sesion = contextoRequest.requerirSesion();
    exigirAlcanceSi(sesion, 'documento.leer');
    return this.runner.runEnTenant(async (trx) => {
      const decodificado = e.cursor ? this.cursor.decodificar(e.cursor) : null;
      const profesionales = await this.repo.profesionalesConFaltantes(trx, sesion.tenant.id, {
        estadoHabilitacion: e.estadoHabilitacion,
        tipoDocumentoId: e.tipoDocumentoId,
        anio: e.anio,
        cursor: decodificado,
        limite: e.limite + 1,
      });
      const hayMas = profesionales.length > e.limite;
      const pagina = hayMas ? profesionales.slice(0, e.limite) : profesionales;
      const datos = await this.repo.agruparFaltantes(trx, sesion.tenant.id, pagina, {
        tipoDocumentoId: e.tipoDocumentoId,
        anio: e.anio,
      });
      const ultimo = pagina[pagina.length - 1];
      return {
        datos,
        siguienteCursor:
          hayMas && ultimo ? this.cursor.codificar(ultimo.nombreCompleto, ultimo.id) : null,
      };
    });
  }
}
