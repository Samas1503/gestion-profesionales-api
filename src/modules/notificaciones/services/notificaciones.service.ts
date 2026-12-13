import { Injectable } from '@nestjs/common';
import { contextoRequest } from '../../../common/contexto/contexto-request';
import { CursorService } from '../../../common/pagination/cursor.service';
import { Pagina } from '../../../common/pagination/pagina';
import { TransactionRunner } from '../../../database/transaction-runner';
import { NotificacionEntidad } from '../entities/notificacion.entity';
import { NotificacionesRepository } from '../repositories/notificaciones.repository';

@Injectable()
export class NotificacionesService {
  constructor(
    private readonly runner: TransactionRunner,
    private readonly repo: NotificacionesRepository,
    private readonly cursor: CursorService,
  ) {}

  /**
   * GET /v1/notificaciones (HU/profesional propio): la política RLS
   * `notificaciones_roles_lectura` ya limita a filas cuyo turno pertenece al
   * profesional del contexto; `app.current_profesional_id` lo fija la sesión.
   * `destino` y `payload` jamás se seleccionan (DTO `Notificacion`, spec §7).
   */
  async listarPropias(e: {
    estado?: string;
    desde?: string;
    hasta?: string;
    limite: number;
    cursor?: string;
  }): Promise<Pagina<NotificacionEntidad>> {
    contextoRequest.requerirSesion();
    return this.runner.runEnTenant(async (trx) => {
      const decodificado = e.cursor ? this.cursor.decodificar(e.cursor) : null;
      const filas = await this.repo.listarPropias(trx, {
        estado: e.estado,
        desde: e.desde,
        hasta: e.hasta,
        limite: e.limite + 1,
        cursor: decodificado,
      });
      const hayMas = filas.length > e.limite;
      const datos = hayMas ? filas.slice(0, e.limite) : filas;
      const ultima = datos[datos.length - 1];
      return {
        datos,
        siguienteCursor:
          hayMas && ultima ? this.cursor.codificar(ultima.programadaPara, ultima.id) : null,
      };
    });
  }
}
