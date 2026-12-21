import { Injectable } from '@nestjs/common';
import { TransactionRunner } from '../../../database/transaction-runner';
import { CursorService } from '../../../common/pagination/cursor.service';
import { Pagina } from '../../../common/pagination/pagina';
import { AuditoriaRepository, FiltrosListado } from '../auditoria.repository';
import { AuditoriaItem, aItem, isoConOffset } from '../mappers/auditoria.mapper';

/** Lectura de la auditoría del tenant (GET /v1/auditoria). El controller no toca la base. */
@Injectable()
export class AuditoriaConsultaService {
  constructor(
    private readonly repo: AuditoriaRepository,
    private readonly runner: TransactionRunner,
    private readonly cursor: CursorService,
  ) {}

  async listar(
    filtros: Omit<FiltrosListado, 'cursor' | 'limite'> & { cursor?: string; limite?: number },
  ): Promise<Pagina<AuditoriaItem>> {
    const limite = filtros.limite ?? 50;
    const cursor = filtros.cursor ? this.cursor.decodificar(filtros.cursor) : undefined;
    const filas = await this.runner.runEnTenant((trx) =>
      this.repo.listar(trx, { ...filtros, cursor, limite }),
    );
    const hayMas = filas.length > limite;
    const pagina = hayMas ? filas.slice(0, limite) : filas;
    const ultima = pagina[pagina.length - 1];
    return {
      datos: pagina.map(aItem),
      siguienteCursor:
        hayMas && ultima
          ? this.cursor.codificar(isoConOffset(ultima.ocurrido_en), ultima.id)
          : null,
    };
  }
}
