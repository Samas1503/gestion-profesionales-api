import { Injectable } from '@nestjs/common';
import { contextoRequest } from '../../../common/contexto/contexto-request';
import { ErrorDeDominio } from '../../../common/errors/error-de-dominio';
import { CursorService } from '../../../common/pagination/cursor.service';
import { Pagina } from '../../../common/pagination/pagina';
import { TransactionRunner } from '../../../database/transaction-runner';
import {
  PanelResumenEntity,
  ProfesionalDocumentacionPendienteEntity,
} from '../entities/panel.entity';
import { PanelRepository } from '../repositories/panel.repository';

@Injectable()
export class PanelService {
  constructor(
    private readonly runner: TransactionRunner,
    private readonly repo: PanelRepository,
    private readonly cursor: CursorService,
  ) {}

  async resumen(): Promise<PanelResumenEntity> {
    const sesion = contextoRequest.requerirSesion();
    return this.runner.runEnTenant(async (trx) => {
      const [matriculados, documentacion, actividadReciente] = await Promise.all([
        this.repo.conteosMatriculados(trx, sesion.tenant.id),
        this.repo.conteosDocumentacion(trx, sesion.tenant.id),
        this.repo.actividadReciente(trx, sesion.tenant.id),
      ]);
      return {
        generadoEn: new Date().toISOString(),
        matriculados,
        documentacion,
        actividadReciente,
      };
    });
  }

  async documentacionFaltante(e: {
    estadoHabilitacion?: 'habilitado' | 'no_habilitado' | 'pendiente';
    limite: number;
    cursor?: string;
  }): Promise<Pagina<ProfesionalDocumentacionPendienteEntity>> {
    const sesion = contextoRequest.requerirSesion();
    return this.runner.runEnTenant(async (trx) => {
      const decodificado = e.cursor ? this.cursor.decodificar(e.cursor) : null;
      if (decodificado && decodificado.id !== (e.estadoHabilitacion ?? '')) {
        throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'Cursor inválido para esos filtros');
      }
      const desplazamiento = decodificado ? Number(decodificado.k) : 0;
      if (!Number.isSafeInteger(desplazamiento) || desplazamiento < 0) {
        throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'Cursor inválido');
      }
      const todos = await this.repo.pendientesPorProfesional(
        trx,
        sesion.tenant.id,
        e.estadoHabilitacion,
      );
      const datos = todos.slice(desplazamiento, desplazamiento + e.limite);
      const siguiente = desplazamiento + datos.length;
      return {
        datos,
        siguienteCursor:
          siguiente < todos.length && datos.length
            ? this.cursor.codificar(String(siguiente), e.estadoHabilitacion ?? '')
            : null,
      };
    });
  }
}
