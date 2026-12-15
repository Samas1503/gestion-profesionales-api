import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { contextoRequest } from '../../../common/contexto/contexto-request';
import { ErrorDeDominio } from '../../../common/errors/error-de-dominio';
import { CursorService } from '../../../common/pagination/cursor.service';
import { Pagina } from '../../../common/pagination/pagina';
import { borrarLogico, restaurar } from '../../../database/borrado-logico';
import { TransactionRunner } from '../../../database/transaction-runner';
import { AuditoriaService } from '../../auditoria/auditoria.service';
import { EstadoSugerencia, SugerenciaEntity, TipoSugerencia } from '../entities/sugerencia.entity';
import { SugerenciasRepository } from '../repositories/sugerencias.repository';

const TRANSICIONES: Record<EstadoSugerencia, readonly EstadoSugerencia[]> = {
  nueva: ['en_revision', 'cerrada'],
  en_revision: ['respondida', 'cerrada'],
  respondida: ['cerrada'],
  cerrada: [],
};

function exigirProfesionalVinculado(): { profesionalId: string; userId: string } {
  const sesion = contextoRequest.requerirSesion();
  if (!sesion.roles.includes('profesional')) throw new ErrorDeDominio('SIN_PERMISO');
  if (!sesion.profesionalId) throw new ErrorDeDominio('PROFESIONAL_NO_VINCULADO');
  return { profesionalId: sesion.profesionalId, userId: sesion.userId };
}

@Injectable()
export class SugerenciasService {
  constructor(
    private readonly runner: TransactionRunner,
    private readonly repo: SugerenciasRepository,
    private readonly auditoria: AuditoriaService,
    private readonly cursor: CursorService,
  ) {}

  async crear(e: {
    tipo: TipoSugerencia;
    texto: string;
  }): Promise<{ sugerencia: SugerenciaEntity; mostrarAutor: boolean }> {
    const sesion = contextoRequest.requerirSesion();
    const { profesionalId } = exigirProfesionalVinculado();
    return this.runner.runEnTenant(async (trx) => {
      const nombre = await this.repo.autorNombre(trx, sesion.tenant.id, profesionalId);
      if (!nombre) throw new ErrorDeDominio('PROFESIONAL_NO_VINCULADO');
      const id = randomUUID();
      await this.repo.insertar(trx, sesion.tenant.id, {
        id,
        tipo: e.tipo,
        texto: e.texto,
        autorProfesionalId: profesionalId,
      });
      await this.auditoria.registrar(trx, {
        accion: 'sugerencia.registrar',
        recursoTipo: 'sugerencia',
        recursoId: id,
        detalle: {},
      });
      const mostrarAutor = await this.repo.mostrarAutor(trx, sesion.tenant.id);
      return {
        mostrarAutor,
        sugerencia: {
          id,
          tipo: e.tipo,
          texto: e.texto,
          estado: 'nueva',
          autor: { profesionalId, nombreCompleto: nombre },
          respuesta: null,
          respondidaPor: null,
          respondidaEn: null,
          cerradaEn: null,
          creadoEn: new Date().toISOString(),
        },
      };
    });
  }

  async listar(e: {
    estado?: EstadoSugerencia;
    tipo?: TipoSugerencia;
    incluirEliminados?: boolean;
    limite: number;
    cursor?: string;
  }): Promise<{ pagina: Pagina<SugerenciaEntity>; mostrarAutor: boolean }> {
    const sesion = contextoRequest.requerirSesion();
    if (e.incluirEliminados) {
      const permiso = sesion.permisos?.some(
        (p) => p.codigo === 'eliminados.ver' && (p.alcance === 'si' || p.alcance === 'propio'),
      );
      if (!permiso) throw new ErrorDeDominio('SIN_PERMISO');
    }
    return this.runner.runEnTenant(
      async (trx) => {
        const decodificado = e.cursor ? this.cursor.decodificar(e.cursor) : null;
        const filas = await this.repo.listar(trx, sesion.tenant.id, {
          estado: e.estado,
          tipo: e.tipo,
          cursor: decodificado,
          limite: e.limite + 1,
        });
        const hayMas = filas.length > e.limite;
        const datos = hayMas ? filas.slice(0, e.limite) : filas;
        const ultimo = datos[datos.length - 1];
        const mostrarAutor = await this.repo.mostrarAutor(trx, sesion.tenant.id);
        const filtros = [
          ...(e.estado ? ['estado'] : []),
          ...(e.tipo ? ['tipo'] : []),
          ...(e.incluirEliminados ? ['incluirEliminados'] : []),
        ];
        await this.auditoria.registrar(trx, {
          accion: 'sugerencia.leer',
          recursoTipo: 'sugerencia',
          recursoId: null,
          detalle: { cantidad: datos.length, filtros },
        });
        return {
          mostrarAutor,
          pagina: {
            datos,
            siguienteCursor:
              hayMas && ultimo ? this.cursor.codificar(ultimo.creadoEn, ultimo.id) : null,
          },
        };
      },
      { verEliminados: e.incluirEliminados === true },
    );
  }

  async obtener(id: string): Promise<{ sugerencia: SugerenciaEntity; mostrarAutor: boolean }> {
    const sesion = contextoRequest.requerirSesion();
    return this.runner.runEnTenant(async (trx) => {
      const sugerencia = await this.repo.buscarPorId(trx, sesion.tenant.id, id);
      if (!sugerencia) throw new ErrorDeDominio('NO_ENCONTRADO');
      const mostrarAutor = await this.repo.mostrarAutor(trx, sesion.tenant.id);
      await this.auditoria.registrar(trx, {
        accion: 'sugerencia.leer',
        recursoTipo: 'sugerencia',
        recursoId: id,
        detalle: {},
      });
      return { sugerencia, mostrarAutor };
    });
  }

  async gestionar(
    id: string,
    cambios: { estado?: EstadoSugerencia; respuesta?: string },
  ): Promise<{ sugerencia: SugerenciaEntity; mostrarAutor: boolean }> {
    if (cambios.estado === undefined && cambios.respuesta === undefined) {
      throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'Debe enviar al menos un cambio');
    }
    const sesion = contextoRequest.requerirSesion();
    return this.runner.runEnTenant(async (trx) => {
      const antes = await this.repo.buscarParaActualizar(trx, sesion.tenant.id, id);
      if (!antes) throw new ErrorDeDominio('NO_ENCONTRADO');
      if (antes.estado === 'cerrada') throw new ErrorDeDominio('ESTADO_INVALIDO');

      const destino = cambios.estado;
      if (destino !== undefined && !TRANSICIONES[antes.estado].includes(destino)) {
        throw new ErrorDeDominio('ESTADO_INVALIDO');
      }
      if (destino === 'respondida' && !cambios.respuesta && !antes.respuesta) {
        throw new ErrorDeDominio(
          'SOLICITUD_INVALIDA',
          'respuesta es requerida para pasar a respondida',
        );
      }

      await this.repo.actualizarGestion(trx, sesion.tenant.id, id, {
        estado: destino,
        respuesta: cambios.respuesta,
        respondidaPor:
          cambios.respuesta !== undefined || destino === 'respondida' ? sesion.userId : undefined,
        actualizarRespuestaEn: cambios.respuesta !== undefined || destino === 'respondida',
        cerrar: destino === 'cerrada',
      });
      await this.auditoria.registrar(trx, {
        accion: 'sugerencia.gestionar',
        recursoTipo: 'sugerencia',
        recursoId: id,
        detalle: {
          campos: [
            ...(destino !== undefined ? ['estado'] : []),
            ...(cambios.respuesta !== undefined ? ['respuesta'] : []),
          ],
        },
      });
      const sugerencia = await this.repo.buscarPorId(trx, sesion.tenant.id, id);
      if (!sugerencia) throw new ErrorDeDominio('NO_ENCONTRADO');
      const mostrarAutor = await this.repo.mostrarAutor(trx, sesion.tenant.id);
      return { sugerencia, mostrarAutor };
    });
  }

  async eliminar(id: string, motivo?: string): Promise<void> {
    if (!motivo) throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'motivo es requerido');
    const sesion = contextoRequest.requerirSesion();
    await this.runner.runEnTenant(
      async (trx) => {
        const antes = await this.repo.buscarPorId(trx, sesion.tenant.id, id);
        if (!antes) throw new ErrorDeDominio('NO_ENCONTRADO');
        await borrarLogico(trx, {
          tabla: 'sugerencias',
          id,
          tenantId: sesion.tenant.id,
          motivo,
          userId: sesion.userId,
        });
        await this.auditoria.registrar(trx, {
          accion: 'sugerencia.eliminar',
          recursoTipo: 'sugerencia',
          recursoId: id,
          detalle: { motivo },
        });
      },
      { verEliminados: true },
    );
  }

  async restaurar(id: string): Promise<{ sugerencia: SugerenciaEntity; mostrarAutor: boolean }> {
    const sesion = contextoRequest.requerirSesion();
    return this.runner.runEnTenant(
      async (trx) => {
        await restaurar(trx, { tabla: 'sugerencias', id, tenantId: sesion.tenant.id });
        const sugerencia = await this.repo.buscarPorId(trx, sesion.tenant.id, id);
        if (!sugerencia) throw new ErrorDeDominio('NO_ENCONTRADO');
        await this.auditoria.registrar(trx, {
          accion: 'sugerencia.restaurar',
          recursoTipo: 'sugerencia',
          recursoId: id,
          detalle: {},
        });
        const mostrarAutor = await this.repo.mostrarAutor(trx, sesion.tenant.id);
        return { sugerencia, mostrarAutor };
      },
      { verEliminados: true },
    );
  }
}
