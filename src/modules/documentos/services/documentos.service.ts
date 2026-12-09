import { Injectable } from '@nestjs/common';
import { contextoRequest, Sesion } from '../../../common/contexto/contexto-request';
import { ErrorDeDominio } from '../../../common/errors/error-de-dominio';
import { CursorService } from '../../../common/pagination/cursor.service';
import { Pagina } from '../../../common/pagination/pagina';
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
  return { estado: d.estado, anio: d.anio };
}

/**
 * Los endpoints internos son solo para alcance `si`: el profesional con
 * alcance `propio` no lista ni registra documentación por estas rutas
 * (etapa 1 §7); su lectura propia es del módulo de legajos.
 */
function exigirAlcanceSi(sesion: Sesion, permiso: string): void {
  const efectivo = sesion.permisos?.find((p) => p.codigo === permiso);
  if (efectivo?.alcance !== 'si') throw new ErrorDeDominio('SIN_PERMISO');
}

@Injectable()
export class DocumentosService {
  constructor(
    private readonly runner: TransactionRunner,
    private readonly repo: DocumentosRepository,
    private readonly auditoria: AuditoriaService,
    private readonly cursor: CursorService,
  ) {}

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
    estado: EstadoDocumento;
    anio?: number;
    presentadoEn?: string;
  }): Promise<DocumentoEntity> {
    const sesion = contextoRequest.requerirSesion();
    exigirAlcanceSi(sesion, 'documento.crear');
    return this.runner.runEnTenant(async (trx) => {
      // 422 REFERENCIA_INVALIDA antes de insertar: el profesional y el tipo
      // tienen que existir y ser del tenant (la FK compuesta lo respalda).
      const profesional = await this.repo.existeProfesional(trx, sesion.tenant.id, e.profesionalId);
      if (!profesional)
        throw new ErrorDeDominio('REFERENCIA_INVALIDA', 'El profesional no existe en el tenant');
      const tipo = await this.repo.existeTipo(trx, sesion.tenant.id, e.tipoDocumentoId);
      if (!tipo)
        throw new ErrorDeDominio(
          'REFERENCIA_INVALIDA',
          'El tipo de documento no existe en el tenant',
        );
      // presentadoEn: requerido si estado es presentado, con default now.
      const presentadoEn =
        e.estado === 'presentado'
          ? (e.presentadoEn ?? new Date().toISOString())
          : (e.presentadoEn ?? null);
      const creado = await this.repo.insertar(trx, sesion.tenant.id, {
        profesionalId: e.profesionalId,
        tipoDocumentoId: e.tipoDocumentoId,
        estado: e.estado,
        anio: e.anio ?? null,
        presentadoEn,
      });
      await this.auditoria.registrar(trx, {
        accion: 'documento.crear',
        recursoTipo: 'documento',
        recursoId: creado.id,
        despues: snapshot(creado),
      });
      return creado;
    });
  }

  async actualizar(
    documentoId: string,
    cambios: { estado?: EstadoDocumento; anio?: number; presentadoEn?: string },
  ): Promise<DocumentoEntity> {
    const sesion = contextoRequest.requerirSesion();
    exigirAlcanceSi(sesion, 'documento.actualizar');
    if (Object.values(cambios).every((v) => v === undefined))
      throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'Debe enviar al menos un cambio');
    return this.runner.runEnTenant(async (trx) => {
      // 404 uniforme: inexistente, ajeno o eliminado responden igual.
      const antes = await this.repo.buscarPorId(trx, sesion.tenant.id, documentoId);
      if (!antes) throw new ErrorDeDominio('NO_ENCONTRADO');
      // Si queda presentado sin fecha de presentación, se completa con ahora.
      const estadoFinal = cambios.estado ?? antes.estado;
      const efectivos = { ...cambios };
      if (estadoFinal === 'presentado' && !efectivos.presentadoEn && !antes.presentadoEn)
        efectivos.presentadoEn = new Date().toISOString();
      await this.repo.actualizar(trx, sesion.tenant.id, documentoId, efectivos);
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
