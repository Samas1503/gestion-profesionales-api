import { Injectable } from '@nestjs/common';
import { contextoRequest } from '../../../common/contexto/contexto-request';
import { TransactionRunner } from '../../../database/transaction-runner';
import { Trx } from '../../../database/db-driver';
import {
  BloqueActividad,
  BloqueContenidos,
  BloqueCredenciales,
  BloqueDocumentacion,
  BloqueLegajos,
  BloqueUsuarios,
  Estadisticas,
} from '../entities/estadisticas.entity';
import { EstadisticasRepository } from '../repositories/estadisticas.repository';

/**
 * GET /v1/estadisticas: el endpoint pide `estadistica.leer` y cada bloque se
 * computa solo si el actor tiene además el permiso de base en alcance `si`
 * (legajos: profesional.leer; credenciales: credencial.leer; documentacion:
 * documento.leer; contenidos: contenido.leer; usuarios: usuario.leer;
 * actividad: auditoria.leer). Sin permiso de base el bloque sale en null:
 * el tablero nunca filtra datos de un recurso que el actor no puede leer.
 */
@Injectable()
export class EstadisticasService {
  constructor(
    private readonly runner: TransactionRunner,
    private readonly repo: EstadisticasRepository,
  ) {}

  async obtener(anio?: number): Promise<Estadisticas> {
    const sesion = contextoRequest.requerirSesion();
    const tenantId = sesion.tenant.id;
    const permisos = sesion.permisos ?? [];
    const tieneSi = (codigo: string) =>
      permisos.some((p) => p.codigo === codigo && p.alcance === 'si');

    return this.runner.runEnTenant(async (trx) => {
      const anioRef = anio ?? (await this.repo.anioActual(trx));
      return {
        generadoEn: new Date().toISOString(),
        anio: anioRef,
        legajos: tieneSi('profesional.leer') ? await this.legajos(trx, tenantId) : null,
        credenciales: tieneSi('credencial.leer') ? await this.credenciales(trx, tenantId) : null,
        documentacion: tieneSi('documento.leer')
          ? await this.documentacion(trx, tenantId, anioRef)
          : null,
        contenidos: tieneSi('contenido.leer') ? await this.contenidos(trx, tenantId) : null,
        usuarios: tieneSi('usuario.leer') ? await this.usuarios(trx, tenantId) : null,
        actividad: tieneSi('auditoria.leer') ? await this.actividad(trx, tenantId) : null,
      };
    });
  }

  private async legajos(trx: Trx, tenantId: string): Promise<BloqueLegajos> {
    const resumen = await this.repo.resumenLegajos(trx, tenantId);
    const [altasPorAnio, porLocalidad, especialidades] = await Promise.all([
      this.repo.altasPorAnio(trx, tenantId),
      this.repo.legajosPorLocalidad(trx, tenantId),
      this.repo.especialidadesConteo(trx, tenantId),
    ]);
    return {
      total: resumen.total,
      porEstado: {
        habilitado: resumen.habilitado,
        noHabilitado: resumen.noHabilitado,
        pendiente: resumen.pendiente,
      },
      altasPorAnio,
      porLocalidad,
      especialidades,
      sinFechaAlta: resumen.sinFechaAlta,
    };
  }

  private async credenciales(trx: Trx, tenantId: string): Promise<BloqueCredenciales> {
    const resumen = await this.repo.resumenCredenciales(trx, tenantId);
    const emitidasPorMes = await this.repo.emitidasPorMes(trx, tenantId);
    return {
      habilitados: resumen.habilitados,
      conCredencialVigente: resumen.conCredencialVigente,
      sinCredencialVigente: resumen.habilitados - resumen.conCredencialVigente,
      emitidasPorMes,
    };
  }

  private async documentacion(
    trx: Trx,
    tenantId: string,
    anio: number,
  ): Promise<BloqueDocumentacion> {
    const totalLegajos = (await this.repo.resumenLegajos(trx, tenantId)).total;
    const [legajosConFaltantes, faltantesPorTipo] = await Promise.all([
      this.repo.legajosConFaltantes(trx, tenantId, anio),
      this.repo.faltantesPorTipo(trx, tenantId, anio),
    ]);
    return {
      anio,
      legajosConFaltantes,
      legajosCompletos: totalLegajos - legajosConFaltantes,
      faltantesPorTipo,
    };
  }

  private async contenidos(trx: Trx, tenantId: string): Promise<BloqueContenidos> {
    const resumen = await this.repo.resumenContenidos(trx, tenantId);
    const actividadesPorMes = await this.repo.actividadesPorMes(trx, tenantId);
    const vacio = { publicados: 0, borradores: 0 };
    return {
      porTipo: {
        curso: resumen.porTipo['curso'] ?? vacio,
        evento: resumen.porTipo['evento'] ?? vacio,
        autoridad: resumen.porTipo['autoridad'] ?? vacio,
        legislacion: resumen.porTipo['legislacion'] ?? vacio,
      },
      proximos: resumen.proximos,
      actividadesPorMes,
    };
  }

  private async usuarios(trx: Trx, tenantId: string): Promise<BloqueUsuarios> {
    const [porEstado, porRol] = await Promise.all([
      this.repo.usuariosPorEstadoValidacion(trx, tenantId),
      this.repo.usuariosPorRol(trx, tenantId),
    ]);
    const conteo = { pendiente: 0, validado: 0, rechazado: 0 };
    for (const fila of porEstado) {
      if (fila.estado in conteo) conteo[fila.estado as keyof typeof conteo] = fila.cantidad;
    }
    const roles: Record<string, number> = {};
    for (const fila of porRol) roles[fila.rol] = fila.cantidad;
    return {
      total: porEstado.reduce((suma, fila) => suma + fila.cantidad, 0),
      porEstado: conteo,
      porRol: roles,
    };
  }

  private async actividad(trx: Trx, tenantId: string): Promise<BloqueActividad> {
    const [porDia, recientes] = await Promise.all([
      this.repo.actividadPorDia(trx, tenantId),
      this.repo.actividadReciente(trx, tenantId),
    ]);
    return { porDia, recientes };
  }
}
