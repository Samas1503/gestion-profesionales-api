import { Injectable } from '@nestjs/common';
import { contextoRequest, Sesion } from '../../../common/contexto/contexto-request';
import { ErrorDeDominio } from '../../../common/errors/error-de-dominio';
import { CursorService } from '../../../common/pagination/cursor.service';
import { Pagina } from '../../../common/pagination/pagina';
import { TransactionRunner } from '../../../database/transaction-runner';
import { AuditoriaService } from '../../auditoria/auditoria.service';
import { TipoDocumentoEntity } from '../entities/tipo-documento.entity';
import { TiposDocumentoRepository } from '../repositories/tipos-documento.repository';

/** Solo los campos de la lista blanca de auditoría para tipo_documento. */
function snapshot(t: TipoDocumentoEntity): Record<string, unknown> {
  return { codigo: t.codigo, nombre: t.nombre, obligatorio: t.obligatorio };
}

/**
 * Los endpoints internos son solo para alcance `si` (presidencia y
 * secretaría en escritura): el alcance `propio` no aplica al catálogo.
 */
function exigirAlcanceSi(sesion: Sesion, permiso: string): void {
  const efectivo = sesion.permisos?.find((p) => p.codigo === permiso);
  if (efectivo?.alcance !== 'si') throw new ErrorDeDominio('SIN_PERMISO');
}

@Injectable()
export class TiposDocumentoService {
  constructor(
    private readonly runner: TransactionRunner,
    private readonly repo: TiposDocumentoRepository,
    private readonly auditoria: AuditoriaService,
    private readonly cursor: CursorService,
  ) {}

  async listar(e: { limite: number; cursor?: string }): Promise<Pagina<TipoDocumentoEntity>> {
    const sesion = contextoRequest.requerirSesion();
    exigirAlcanceSi(sesion, 'tipo_documento.leer');
    return this.runner.runEnTenant(async (trx) => {
      const decodificado = e.cursor ? this.cursor.decodificar(e.cursor) : null;
      const filas = await this.repo.listar(trx, sesion.tenant.id, {
        cursor: decodificado,
        limite: e.limite + 1,
      });
      const hayMas = filas.length > e.limite;
      const datos = hayMas ? filas.slice(0, e.limite) : filas;
      const ultimo = datos[datos.length - 1];
      return {
        datos,
        siguienteCursor: hayMas && ultimo ? this.cursor.codificar(ultimo.codigo, ultimo.id) : null,
      };
    });
  }

  async crear(e: {
    codigo: string;
    nombre: string;
    obligatorio: boolean;
  }): Promise<TipoDocumentoEntity> {
    const sesion = contextoRequest.requerirSesion();
    exigirAlcanceSi(sesion, 'tipo_documento.crear');
    return this.runner.runEnTenant(async (trx) => {
      const creado = await this.repo.insertar(trx, sesion.tenant.id, e);
      await this.auditoria.registrar(trx, {
        accion: 'tipo_documento.crear',
        recursoTipo: 'tipo_documento',
        recursoId: creado.id,
        despues: snapshot(creado),
      });
      return creado;
    });
  }

  async actualizar(
    tipoDocumentoId: string,
    cambios: { codigo?: string; nombre?: string; obligatorio?: boolean },
  ): Promise<TipoDocumentoEntity> {
    const sesion = contextoRequest.requerirSesion();
    exigirAlcanceSi(sesion, 'tipo_documento.actualizar');
    if (Object.values(cambios).every((v) => v === undefined))
      throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'Debe enviar al menos un cambio');
    return this.runner.runEnTenant(async (trx) => {
      // 404 uniforme: inexistente, ajeno o eliminado responden igual.
      const antes = await this.repo.buscarPorId(trx, sesion.tenant.id, tipoDocumentoId);
      if (!antes) throw new ErrorDeDominio('NO_ENCONTRADO');
      await this.repo.actualizar(trx, sesion.tenant.id, tipoDocumentoId, cambios);
      const despues = await this.repo.buscarPorId(trx, sesion.tenant.id, tipoDocumentoId);
      if (!despues) throw new ErrorDeDominio('NO_ENCONTRADO');
      await this.auditoria.registrar(trx, {
        accion: 'tipo_documento.actualizar',
        recursoTipo: 'tipo_documento',
        recursoId: tipoDocumentoId,
        antes: snapshot(antes),
        despues: snapshot(despues),
      });
      return despues;
    });
  }
}
