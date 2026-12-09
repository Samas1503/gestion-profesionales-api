import { Injectable } from '@nestjs/common';
import { ErrorDeDominio } from '../../../common/errors/error-de-dominio';
import { CursorService } from '../../../common/pagination/cursor.service';
import { Pagina } from '../../../common/pagination/pagina';
import { TransactionRunner } from '../../../database/transaction-runner';
import { Trx } from '../../../database/db-driver';
import {
  FormacionPublicaEntidad,
  PadronItemEntidad,
  PerfilPublicoResumenEntidad,
} from '../entities/portal-publico.entity';
import { PortalPublicoRepository } from '../repositories/portal-publico.repository';

@Injectable()
export class PortalPublicoService {
  constructor(
    private readonly runner: TransactionRunner,
    private readonly repo: PortalPublicoRepository,
    private readonly cursor: CursorService,
  ) {}

  /** Slug desconocido o inexistente: mismo 404 que cualquier recurso inexistente. */
  private async tenantIdPublico(trx: Trx, slug: string): Promise<string> {
    const tenantId = await this.repo.tenantIdPorSlug(trx, slug);
    // Sin detalle propio: el cuerpo del 404 tiene que ser idéntico al de
    // cualquier recurso inexistente, para no revelar si el tenant existe.
    if (!tenantId) throw new ErrorDeDominio('NO_ENCONTRADO');
    return tenantId;
  }

  async padron(e: {
    tenantSlug: string;
    q?: string;
    matricula?: string;
    limite: number;
    cursor?: string;
  }): Promise<Pagina<PadronItemEntidad>> {
    return this.runner.runSinTenant(async (trx) => {
      const tenantId = await this.tenantIdPublico(trx, e.tenantSlug);
      const decodificado = e.cursor ? this.cursor.decodificar(e.cursor) : null;
      const filas = await this.repo.padron(trx, tenantId, {
        q: e.q,
        matricula: e.matricula,
        // El cursor del padrón lleva k = nombreCompleto e id = matrícula.
        despues: decodificado ? { nombre: decodificado.k, matricula: decodificado.id } : null,
        limite: e.limite + 1,
      });
      const hayMas = filas.length > e.limite;
      const datos = hayMas ? filas.slice(0, e.limite) : filas;
      const ultimo = datos[datos.length - 1];
      return {
        datos,
        siguienteCursor:
          hayMas && ultimo ? this.cursor.codificar(ultimo.nombreCompleto, ultimo.matricula) : null,
      };
    });
  }

  async perfiles(e: {
    tenantSlug: string;
    q?: string;
    limite: number;
    cursor?: string;
  }): Promise<Pagina<PerfilPublicoResumenEntidad>> {
    return this.runner.runSinTenant(async (trx) => {
      const tenantId = await this.tenantIdPublico(trx, e.tenantSlug);
      const decodificado = e.cursor ? this.cursor.decodificar(e.cursor) : null;
      const filas = await this.repo.perfiles(trx, tenantId, {
        q: e.q ?? null,
        limite: e.limite + 1,
        despuesNombre: decodificado?.k ?? null,
        despuesId: decodificado?.id ?? null,
      });
      const hayMas = filas.length > e.limite;
      const datos = hayMas ? filas.slice(0, e.limite) : filas;
      const ultimo = datos[datos.length - 1];
      return {
        datos,
        siguienteCursor:
          hayMas && ultimo ? this.cursor.codificar(ultimo.nombreCompleto, ultimo.id) : null,
      };
    });
  }

  async perfil(e: {
    tenantSlug: string;
    profesionalId: string;
  }): Promise<{ resumen: PerfilPublicoResumenEntidad; formacion: FormacionPublicaEntidad[] }> {
    return this.runner.runSinTenant(async (trx) => {
      const tenantId = await this.tenantIdPublico(trx, e.tenantSlug);
      // D19: no habilitado, inexistente, eliminado o de otro tenant → mismo 404.
      const resumen = await this.repo.perfil(trx, tenantId, e.profesionalId);
      if (!resumen) throw new ErrorDeDominio('NO_ENCONTRADO');
      const formacion = await this.repo.formaciones(trx, tenantId, e.profesionalId);
      return { resumen, formacion };
    });
  }
}
