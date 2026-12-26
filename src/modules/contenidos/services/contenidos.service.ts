import { Injectable } from '@nestjs/common';
import type { Readable } from 'node:stream';
import { contextoRequest } from '../../../common/contexto/contexto-request';
import { ErrorDeDominio } from '../../../common/errors/error-de-dominio';
import { CursorService } from '../../../common/pagination/cursor.service';
import { Pagina } from '../../../common/pagination/pagina';
import { borrarLogico, restaurar } from '../../../database/borrado-logico';
import { TransactionRunner } from '../../../database/transaction-runner';
import { Trx } from '../../../database/db-driver';
import { AlmacenamientoArchivosService } from '../../archivos/services/almacenamiento-archivos.service';
import { AuditoriaService } from '../../auditoria/auditoria.service';
import {
  ContenidoEntidad,
  ContenidoPublicoEntidad,
  TipoContenido,
} from '../entities/contenido.entity';
import { ContenidosRepository, PortadaArchivo } from '../repositories/contenidos.repository';

const ROLES_ELIMINADOS = ['presidencia', 'secretaria', 'administrador_institucion'];

/** Solo campos de la lista blanca de auditoría; cuerpo jamás se audita con valor. */
function paraAuditoria(c: ContenidoEntidad): Record<string, unknown> {
  return {
    tipo: c.tipo,
    titulo: c.titulo,
    publicado: c.publicado,
    inicio: c.inicio,
    fin: c.fin,
    abiertoOtrasProvincias: c.abiertoOtrasProvincias,
  };
}

function validarFechas(inicio: string | null, fin: string | null): void {
  if (inicio && fin && new Date(inicio).getTime() > new Date(fin).getTime())
    throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'inicio no puede ser posterior a fin');
}

function validarOtrasProvincias(tipo: TipoContenido, abierto: boolean): void {
  // RN-3.9: se rechaza antes de llegar a la base.
  if (abierto && tipo !== 'curso' && tipo !== 'evento')
    throw new ErrorDeDominio(
      'SOLICITUD_INVALIDA',
      'abiertoOtrasProvincias solo puede ser true en curso o evento',
    );
}

@Injectable()
export class ContenidosService {
  constructor(
    private readonly runner: TransactionRunner,
    private readonly repo: ContenidosRepository,
    private readonly auditoria: AuditoriaService,
    private readonly cursor: CursorService,
    private readonly storage: AlmacenamientoArchivosService,
  ) {}

  /** Resuelve el archivo de portada de cada contenido y lo adjunta a la entidad. */
  private async conPortadas(
    trx: Trx,
    tenantId: string,
    datos: ContenidoEntidad[],
  ): Promise<ContenidoEntidad[]> {
    const portadas = await this.repo.portadasDe(
      trx,
      tenantId,
      datos.map((c) => c.id),
    );
    for (const c of datos) c.portadaArchivoId = portadas.get(c.id) ?? null;
    return datos;
  }

  async listar(e: {
    tipo?: TipoContenido;
    publicado?: boolean;
    incluirEliminados?: boolean;
    limite: number;
    cursor?: string;
  }): Promise<Pagina<ContenidoEntidad>> {
    const sesion = contextoRequest.requerirSesion();
    if (e.incluirEliminados && !sesion.roles.some((r) => ROLES_ELIMINADOS.includes(r)))
      throw new ErrorDeDominio('SIN_PERMISO', 'incluirEliminados requiere un rol autorizado');
    return this.runner.runEnTenant(
      async (trx) => {
        const decodificado = e.cursor ? this.cursor.decodificar(e.cursor) : null;
        const filas = await this.repo.listar(trx, sesion.tenant.id, {
          tipo: e.tipo,
          publicado: e.publicado,
          limite: e.limite + 1,
          cursor: decodificado,
        });
        const hayMas = filas.length > e.limite;
        const datos = hayMas ? filas.slice(0, e.limite) : filas;
        const ultima = datos[datos.length - 1];
        return {
          datos: await this.conPortadas(trx, sesion.tenant.id, datos),
          siguienteCursor:
            hayMas && ultima ? this.cursor.codificar(ultima.creadoEn, ultima.id) : null,
        };
      },
      { verEliminados: e.incluirEliminados === true },
    );
  }

  async crear(e: {
    tipo: TipoContenido;
    titulo: string;
    cuerpo?: string;
    inicio?: string;
    fin?: string;
    abiertoOtrasProvincias?: boolean;
    publicado?: boolean;
  }): Promise<ContenidoEntidad> {
    const sesion = contextoRequest.requerirSesion();
    validarFechas(e.inicio ?? null, e.fin ?? null);
    validarOtrasProvincias(e.tipo, e.abiertoOtrasProvincias ?? false);
    return this.runner.runEnTenant(async (trx) => {
      const creado = await this.repo.insertar(trx, sesion.tenant.id, {
        tipo: e.tipo,
        titulo: e.titulo,
        cuerpo: e.cuerpo ?? null,
        inicio: e.inicio ?? null,
        fin: e.fin ?? null,
        abiertoOtrasProvincias: e.abiertoOtrasProvincias ?? false,
        publicado: e.publicado ?? false,
      });
      await this.auditoria.registrar(trx, {
        accion: 'contenido.crear',
        recursoTipo: 'contenido',
        recursoId: creado.id,
        despues: paraAuditoria(creado),
      });
      if (creado.publicado)
        await this.auditoria.registrar(trx, {
          accion: 'contenido.publicar',
          recursoTipo: 'contenido',
          recursoId: creado.id,
          despues: paraAuditoria(creado),
        });
      return creado;
    });
  }

  async obtener(contenidoId: string): Promise<ContenidoEntidad> {
    const sesion = contextoRequest.requerirSesion();
    return this.runner.runEnTenant(async (trx) => {
      // 404 uniforme: inexistente, ajeno o eliminado responden igual.
      const contenido = await this.repo.buscarPorId(trx, sesion.tenant.id, contenidoId);
      if (!contenido) throw new ErrorDeDominio('NO_ENCONTRADO');
      return (await this.conPortadas(trx, sesion.tenant.id, [contenido]))[0];
    });
  }

  async actualizar(
    contenidoId: string,
    cambios: {
      tipo?: TipoContenido;
      titulo?: string;
      cuerpo?: string;
      inicio?: string;
      fin?: string;
      abiertoOtrasProvincias?: boolean;
      publicado?: boolean;
    },
  ): Promise<ContenidoEntidad> {
    const sesion = contextoRequest.requerirSesion();
    if (Object.values(cambios).every((v) => v === undefined))
      throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'Debe enviar al menos un cambio');
    return this.runner.runEnTenant(async (trx) => {
      const antes = await this.repo.buscarPorId(trx, sesion.tenant.id, contenidoId);
      if (!antes) throw new ErrorDeDominio('NO_ENCONTRADO');
      const tipoFinal = cambios.tipo ?? antes.tipo;
      validarFechas(cambios.inicio ?? antes.inicio, cambios.fin ?? antes.fin);
      validarOtrasProvincias(
        tipoFinal,
        cambios.abiertoOtrasProvincias ?? antes.abiertoOtrasProvincias,
      );
      const despues = await this.repo.actualizar(trx, sesion.tenant.id, contenidoId, cambios);
      const cambioPublicado =
        cambios.publicado !== undefined && cambios.publicado !== antes.publicado;
      const cambiosDeEdicion = (
        ['tipo', 'titulo', 'cuerpo', 'inicio', 'fin', 'abiertoOtrasProvincias'] as const
      ).some((campo) => cambios[campo] !== undefined);
      if (cambiosDeEdicion)
        await this.auditoria.registrar(trx, {
          accion: 'contenido.actualizar',
          recursoTipo: 'contenido',
          recursoId: contenidoId,
          antes: paraAuditoria(antes),
          despues: paraAuditoria(despues),
        });
      if (cambioPublicado)
        await this.auditoria.registrar(trx, {
          accion: cambios.publicado ? 'contenido.publicar' : 'contenido.despublicar',
          recursoTipo: 'contenido',
          recursoId: contenidoId,
          antes: paraAuditoria(antes),
          despues: paraAuditoria(despues),
        });
      return (await this.conPortadas(trx, sesion.tenant.id, [despues]))[0];
    });
  }

  async eliminar(contenidoId: string, motivo?: string): Promise<void> {
    const sesion = contextoRequest.requerirSesion();
    await this.runner.runEnTenant(
      async (trx) => {
        const antes = await this.repo.buscarPorId(trx, sesion.tenant.id, contenidoId);
        await borrarLogico(trx, {
          tabla: 'contenidos',
          id: contenidoId,
          tenantId: sesion.tenant.id,
          motivo,
          userId: sesion.userId,
        });
        await this.auditoria.registrar(trx, {
          accion: 'contenido.eliminar',
          recursoTipo: 'contenido',
          recursoId: contenidoId,
          antes: antes ? paraAuditoria(antes) : null,
          detalle: motivo ? { motivo } : {},
        });
      },
      { verEliminados: true },
    );
  }

  async restaurar(contenidoId: string): Promise<ContenidoEntidad> {
    const sesion = contextoRequest.requerirSesion();
    return this.runner.runEnTenant(
      async (trx) => {
        await restaurar(trx, {
          tabla: 'contenidos',
          id: contenidoId,
          tenantId: sesion.tenant.id,
        });
        const contenido = await this.repo.buscarPorId(trx, sesion.tenant.id, contenidoId);
        if (!contenido) throw new ErrorDeDominio('NO_ENCONTRADO');
        await this.auditoria.registrar(trx, {
          accion: 'contenido.restaurar',
          recursoTipo: 'contenido',
          recursoId: contenidoId,
          despues: paraAuditoria(contenido),
        });
        return (await this.conPortadas(trx, sesion.tenant.id, [contenido]))[0];
      },
      { verEliminados: true },
    );
  }

  /** Slug desconocido, inexistente o no provisionado: mismo 404 que un contenido inexistente. */
  private async tenantIdPublico(trx: Trx, slug: string): Promise<string> {
    const tenantId = await this.repo.tenantIdPorSlug(trx, slug);
    if (!tenantId) throw new ErrorDeDominio('NO_ENCONTRADO', 'Tenant inexistente');
    return tenantId;
  }

  /**
   * Rutas públicas por slug (ADR 0020): slug → tenant se resuelve en
   * control plane (`runSinTenant`); la lectura corre con `runEnTenantId`
   * en el schema del tenant.
   */
  private tenantIdResuelto(slug: string): Promise<string> {
    return this.runner.runSinTenant((trx) => this.tenantIdPublico(trx, slug));
  }

  async listarPublicos(e: {
    tenantSlug: string;
    tipo?: TipoContenido;
    abiertoOtrasProvincias?: boolean;
    vigentes?: boolean;
    limite: number;
    cursor?: string;
  }): Promise<Pagina<ContenidoPublicoEntidad>> {
    const tenantId = await this.tenantIdResuelto(e.tenantSlug);
    return this.runner.runEnTenantId(tenantId, async (trx) => {
      const decodificado = e.cursor ? this.cursor.decodificar(e.cursor) : null;
      const filas = await this.repo.listarPublicos(trx, {
        tenantId,
        tipo: e.tipo ?? null,
        abierto: e.abiertoOtrasProvincias ?? null,
        vigentes: e.vigentes ?? true,
        limite: e.limite + 1,
        // k vacío = la última fila de la página no tenía inicio (grupo NULLS LAST).
        despuesInicio: decodificado?.k ? decodificado.k : null,
        despuesId: decodificado?.id ?? null,
      });
      const hayMas = filas.length > e.limite;
      const datos = hayMas ? filas.slice(0, e.limite) : filas;
      const ultima = datos[datos.length - 1];
      return {
        datos,
        siguienteCursor:
          hayMas && ultima ? this.cursor.codificar(ultima.inicio ?? '', ultima.id) : null,
      };
    });
  }

  async obtenerPublico(e: {
    tenantSlug: string;
    contenidoId: string;
  }): Promise<ContenidoPublicoEntidad> {
    const tenantId = await this.tenantIdResuelto(e.tenantSlug);
    return this.runner.runEnTenantId(tenantId, async (trx) => {
      // HU-3.7: no publicado, inexistente, eliminado o de otro tenant → mismo 404.
      const contenido = await this.repo.buscarPublico(trx, tenantId, e.contenidoId);
      if (!contenido) throw new ErrorDeDominio('NO_ENCONTRADO');
      if (contenido.tipo === 'curso' || contenido.tipo === 'evento') {
        contenido.disertantes = await this.repo.disertantesPublicos(
          trx,
          tenantId,
          e.contenidoId,
        );
      }
      contenido.convocatoria =
        contenido.tipo === 'curso'
          ? await this.repo.convocatoriaPublica(trx, tenantId, e.contenidoId)
          : null;
      return contenido;
    });
  }

  /**
   * Bytes de la portada pública de un curso/evento (HU: portada del portal).
   * La función tenant-local decide visibilidad (publicado, no eliminado,
   * tipo curso/evento); cero filas → el mismo 404 uniforme. La ruta interna
   * del archivo nunca sale del servidor.
   */
  async portadaPublica(e: {
    tenantSlug: string;
    contenidoId: string;
  }): Promise<PortadaArchivo & { stream: Readable }> {
    const tenantId = await this.tenantIdResuelto(e.tenantSlug);
    const portada = await this.runner.runEnTenantId(tenantId, (trx) =>
      this.repo.portadaPublica(trx, tenantId, e.contenidoId),
    );
    if (!portada) throw new ErrorDeDominio('NO_ENCONTRADO');
    return { ...portada, stream: await this.storage.abrir(portada.rutaRelativa) };
  }
}
