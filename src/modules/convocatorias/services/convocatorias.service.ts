import { Injectable } from '@nestjs/common';
import { contextoRequest } from '../../../common/contexto/contexto-request';
import { ErrorDeDominio } from '../../../common/errors/error-de-dominio';
import { Pagina } from '../../../common/pagination/pagina';
import { CursorService } from '../../../common/pagination/cursor.service';
import { borrarLogico } from '../../../database/borrado-logico';
import { TransactionRunner } from '../../../database/transaction-runner';
import { Trx } from '../../../database/db-driver';
import { AuditoriaService } from '../../auditoria/auditoria.service';
import { PermisosService } from '../../permisos/permisos.service';
import {
  AsignarDisertantesDto,
  CobroInscripcionDto,
  ConvocatoriaUpsertDto,
  DisertanteAltaDto,
  DisertanteCambiosDto,
  InscripcionCambiosDto,
  InscripcionManualDto,
} from '../dto/convocatorias.dto';
import {
  ComprobanteInternoEntidad,
  ConvocatoriaEntidad,
  DisertanteAsignadoEntidad,
  DisertanteEntidad,
  EstadoInscripcion,
  InscripcionEntidad,
  ResumenInscripcionesEntidad,
  TipoInscripto,
} from '../entities/convocatorias.entity';
import { ConvocatoriasRepository } from '../repositories/convocatorias.repository';

function normalizarNombre(valor: string): string {
  return valor.trim().replace(/\s+/g, ' ');
}

function normalizarEmail(valor: string | undefined): string | null {
  const limpio = valor?.trim().toLowerCase();
  return limpio ? limpio : null;
}

function normalizarTelefono(valor: string | undefined): string | null {
  const limpio = valor?.trim().replace(/\s+/g, '');
  return limpio ? limpio : null;
}

function tipoDestinatario(tipo: TipoInscripto): string {
  return tipo === 'matriculado'
    ? 'matriculados'
    : tipo === 'no_matriculado'
      ? 'no_matriculados'
      : 'estudiantes';
}

function paraAuditoriaConvocatoria(c: ConvocatoriaEntidad): Record<string, unknown> {
  return {
    apertura: c.apertura,
    cierre: c.cierre,
    cupo: c.cupo,
    destinatarios: c.destinatarios,
    costo: c.costo,
  };
}

@Injectable()
export class ConvocatoriasService {
  constructor(
    private readonly runner: TransactionRunner,
    private readonly repo: ConvocatoriasRepository,
    private readonly cursor: CursorService,
    private readonly auditoria: AuditoriaService,
    private readonly permisos: PermisosService,
  ) {}

  /** Las rutas internas de inscripciones no admiten el alcance propio del profesional. */
  private exigirAlcanceInstitucional(permiso: string): void {
    const sesion = contextoRequest.requerirSesion();
    const alcance = this.permisos.alcanceDe(sesion.roles, permiso);
    if (alcance !== 'si') throw new ErrorDeDominio('SIN_PERMISO');
  }

  private exigirProfesionalVinculado(): { profesionalId: string; userId: string } {
    const sesion = contextoRequest.requerirSesion();
    if (!sesion.profesionalId) throw new ErrorDeDominio('PROFESIONAL_NO_VINCULADO');
    return { profesionalId: sesion.profesionalId, userId: sesion.userId };
  }

  private decodificarCursor(cursor?: string): { k: string; id: string } | null {
    return cursor ? this.cursor.decodificar(cursor) : null;
  }

  private pagina<T extends { id: string }>(
    datos: T[],
    limite: number,
    clave: (item: T) => string,
  ): Pagina<T> {
    const hayMas = datos.length > limite;
    const items = hayMas ? datos.slice(0, limite) : datos;
    const ultima = items[items.length - 1];
    return {
      datos: items,
      siguienteCursor: hayMas && ultima ? this.cursor.codificar(clave(ultima), ultima.id) : null,
    };
  }

  private async contenidoCurso(trx: Trx, tenantId: string, contenidoId: string) {
    const contenido = await this.repo.buscarContenido(trx, tenantId, contenidoId);
    if (!contenido) throw new ErrorDeDominio('NO_ENCONTRADO');
    if (contenido.tipo !== 'curso') {
      throw new ErrorDeDominio(
        'REFERENCIA_INVALIDA',
        'Las convocatorias e inscripciones de esta etapa solo aplican a cursos',
      );
    }
    return contenido;
  }

  private async contenidoCursoOEvento(trx: Trx, tenantId: string, contenidoId: string) {
    const contenido = await this.repo.buscarContenido(trx, tenantId, contenidoId);
    if (!contenido) throw new ErrorDeDominio('NO_ENCONTRADO');
    if (contenido.tipo !== 'curso' && contenido.tipo !== 'evento') {
      throw new ErrorDeDominio(
        'REFERENCIA_INVALIDA',
        'Los disertantes solo pueden asignarse a cursos o eventos',
      );
    }
    return contenido;
  }

  private validarVentana(convocatoria: ConvocatoriaEntidad): void {
    const ahora = Date.now();
    const apertura = new Date(convocatoria.apertura).getTime();
    const cierre = new Date(convocatoria.cierre).getTime();
    if (ahora < apertura) {
      throw new ErrorDeDominio('CONVOCATORIA_CERRADA', 'La convocatoria todavía no está abierta');
    }
    if (ahora > cierre) {
      throw new ErrorDeDominio('CONVOCATORIA_CERRADA', 'La convocatoria está cerrada');
    }
  }

  private async validarInscripcionPosible(
    trx: Trx,
    tenantId: string,
    convocatoria: ConvocatoriaEntidad,
    tipoInscripto: TipoInscripto,
  ): Promise<void> {
    this.validarVentana(convocatoria);
    if (!convocatoria.destinatarios.includes(tipoDestinatario(tipoInscripto) as never)) {
      throw new ErrorDeDominio('DESTINATARIO_NO_HABILITADO');
    }
    if (convocatoria.cupo !== null) {
      const ocupadas = await this.repo.contarInscripcionesActivas(trx, tenantId, convocatoria.id);
      if (ocupadas >= convocatoria.cupo) {
        throw new ErrorDeDominio('CONVOCATORIA_SIN_CUPO');
      }
    }
  }

  private validarContacto(email: string | null, telefono: string | null): void {
    if (!email && !telefono) {
      throw new ErrorDeDominio(
        'REGLA_DE_NEGOCIO',
        'La inscripción necesita al menos un dato de contacto',
      );
    }
  }

  // ── Disertantes ──────────────────────────────────────────────────────────

  async crearDisertante(dto: DisertanteAltaDto): Promise<DisertanteEntidad> {
    const sesion = contextoRequest.requerirSesion();
    return this.runner.runEnTenant(async (trx) => {
      const profesionalId = dto.profesionalId ?? null;
      if (profesionalId) {
        const existe = await this.repo.profesionalExiste(trx, sesion.tenant.id, profesionalId);
        if (!existe) throw new ErrorDeDominio('REFERENCIA_INVALIDA', 'Profesional inexistente');
      }
      const creado = await this.repo.insertarDisertante(trx, sesion.tenant.id, {
        profesionalId,
        nombreCompleto: normalizarNombre(dto.nombreCompleto),
        tituloProfesional: dto.tituloProfesional?.trim() || null,
        presentacion: dto.presentacion?.trim() || null,
      });
      await this.auditoria.registrar(trx, {
        accion: 'disertante.crear',
        recursoTipo: 'disertante',
        recursoId: creado.id,
        detalle: { esExterno: creado.esExterno },
      });
      return creado;
    });
  }

  async listarDisertantes(e: {
    limite: number;
    cursor?: string;
  }): Promise<Pagina<DisertanteEntidad>> {
    const sesion = contextoRequest.requerirSesion();
    return this.runner.runEnTenant(async (trx) => {
      const filas = await this.repo.listarDisertantes(trx, sesion.tenant.id, {
        limite: e.limite + 1,
        cursor: this.decodificarCursor(e.cursor),
      });
      return this.pagina(filas, e.limite, (d) => d.nombreCompleto);
    });
  }

  async obtenerDisertante(id: string): Promise<DisertanteEntidad> {
    const sesion = contextoRequest.requerirSesion();
    return this.runner.runEnTenant(async (trx) => {
      const disertante = await this.repo.buscarDisertante(trx, sesion.tenant.id, id);
      if (!disertante) throw new ErrorDeDominio('NO_ENCONTRADO');
      return disertante;
    });
  }

  async actualizarDisertante(id: string, dto: DisertanteCambiosDto): Promise<DisertanteEntidad> {
    const sesion = contextoRequest.requerirSesion();
    return this.runner.runEnTenant(async (trx) => {
      const antes = await this.repo.buscarDisertante(trx, sesion.tenant.id, id, {
        paraActualizar: true,
      });
      if (!antes) throw new ErrorDeDominio('NO_ENCONTRADO');
      const profesionalIdPresente = Object.prototype.hasOwnProperty.call(dto, 'profesionalId');
      if (profesionalIdPresente && dto.profesionalId) {
        const existe = await this.repo.profesionalExiste(trx, sesion.tenant.id, dto.profesionalId);
        if (!existe) throw new ErrorDeDominio('REFERENCIA_INVALIDA', 'Profesional inexistente');
      }
      const cambios: Parameters<ConvocatoriasRepository['actualizarDisertante']>[3] = {};
      if (profesionalIdPresente) cambios.profesionalId = dto.profesionalId ?? null;
      if (dto.nombreCompleto !== undefined)
        cambios.nombreCompleto = normalizarNombre(dto.nombreCompleto);
      if (Object.prototype.hasOwnProperty.call(dto, 'tituloProfesional'))
        cambios.tituloProfesional = dto.tituloProfesional?.trim() || null;
      if (Object.prototype.hasOwnProperty.call(dto, 'presentacion'))
        cambios.presentacion = dto.presentacion?.trim() || null;
      await this.repo.actualizarDisertante(trx, sesion.tenant.id, id, cambios);
      const despues = await this.repo.buscarDisertante(trx, sesion.tenant.id, id);
      if (!despues) throw new ErrorDeDominio('ERROR_INTERNO');
      await this.auditoria.registrar(trx, {
        accion: 'disertante.actualizar',
        recursoTipo: 'disertante',
        recursoId: id,
        antes: { profesionalId: antes.profesionalId },
        despues: { profesionalId: despues.profesionalId },
      });
      return despues;
    });
  }

  async eliminarDisertante(id: string, motivo?: string): Promise<void> {
    const sesion = contextoRequest.requerirSesion();
    await this.runner.runEnTenant(
      async (trx) => {
        await borrarLogico(trx, {
          tabla: 'disertantes',
          id,
          tenantId: sesion.tenant.id,
          motivo,
          userId: sesion.userId,
        });
        await this.auditoria.registrar(trx, {
          accion: 'disertante.eliminar',
          recursoTipo: 'disertante',
          recursoId: id,
          detalle: motivo ? { motivo } : {},
        });
      },
      { verEliminados: true },
    );
  }

  async asignarDisertantes(
    contenidoId: string,
    dto: AsignarDisertantesDto,
  ): Promise<DisertanteAsignadoEntidad[]> {
    const sesion = contextoRequest.requerirSesion();
    return this.runner.runEnTenant(async (trx) => {
      await this.contenidoCursoOEvento(trx, sesion.tenant.id, contenidoId);
      for (const disertanteId of dto.disertantes) {
        const existe = await this.repo.buscarDisertante(trx, sesion.tenant.id, disertanteId);
        if (!existe) throw new ErrorDeDominio('REFERENCIA_INVALIDA', 'Disertante inexistente');
      }
      const antes = await this.repo.disertantesDeContenido(trx, sesion.tenant.id, contenidoId);
      await this.repo.reemplazarDisertantes(trx, sesion.tenant.id, contenidoId, dto.disertantes);
      const despues = await this.repo.disertantesDeContenido(trx, sesion.tenant.id, contenidoId);
      await this.auditoria.registrar(trx, {
        accion: 'disertante.asignar',
        recursoTipo: 'contenido',
        recursoId: contenidoId,
        detalle: { antes: antes.length, despues: despues.length },
      });
      return despues;
    });
  }

  // ── Convocatorias ────────────────────────────────────────────────────────

  async guardarConvocatoria(
    contenidoId: string,
    dto: ConvocatoriaUpsertDto,
  ): Promise<ConvocatoriaEntidad> {
    const sesion = contextoRequest.requerirSesion();
    if (new Date(dto.apertura).getTime() >= new Date(dto.cierre).getTime()) {
      throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'La apertura debe ser anterior al cierre');
    }
    return this.runner.runEnTenant(async (trx) => {
      await this.contenidoCurso(trx, sesion.tenant.id, contenidoId);
      const antes = await this.repo.buscarConvocatoria(trx, sesion.tenant.id, contenidoId, {
        paraActualizar: true,
      });
      const cupo = dto.cupo ?? null;
      if (antes && cupo !== null) {
        const ocupadas = await this.repo.contarInscripcionesActivas(
          trx,
          sesion.tenant.id,
          antes.id,
        );
        if (cupo < ocupadas) {
          throw new ErrorDeDominio(
            'REGLA_DE_NEGOCIO',
            'El cupo no puede quedar por debajo de las inscripciones vigentes',
          );
        }
      }
      const guardada = await this.repo.upsertConvocatoria(trx, sesion.tenant.id, {
        contenidoId,
        apertura: dto.apertura,
        cierre: dto.cierre,
        cupo,
        destinatarios: dto.destinatarios,
        costo: dto.costo ?? null,
      });
      await this.auditoria.registrar(trx, {
        accion: antes ? 'convocatoria.actualizar' : 'convocatoria.crear',
        recursoTipo: 'convocatoria',
        recursoId: guardada.id,
        antes: antes ? paraAuditoriaConvocatoria(antes) : null,
        despues: paraAuditoriaConvocatoria(guardada),
      });
      return guardada;
    });
  }

  async obtenerConvocatoria(contenidoId: string): Promise<ConvocatoriaEntidad> {
    const sesion = contextoRequest.requerirSesion();
    return this.runner.runEnTenant(async (trx) => {
      const convocatoria = await this.repo.buscarConvocatoria(trx, sesion.tenant.id, contenidoId);
      if (!convocatoria) throw new ErrorDeDominio('CONVOCATORIA_NO_ENCONTRADA');
      return convocatoria;
    });
  }

  // ── Inscripciones ────────────────────────────────────────────────────────

  private async completarYRegistrarInscripcion(
    trx: Trx,
    tenantId: string,
    e: {
      contenidoId: string;
      tipoInscripto: TipoInscripto;
      profesionalId?: string;
      nombreCompleto?: string;
      email?: string;
      telefono?: string;
      userId: string;
      exigirPublicado: boolean;
    },
  ): Promise<InscripcionEntidad> {
    const contenido = await this.contenidoCurso(trx, tenantId, e.contenidoId);
    if (e.exigirPublicado && !contenido.publicado) throw new ErrorDeDominio('NO_ENCONTRADO');
    const inicial = await this.repo.buscarConvocatoria(trx, tenantId, e.contenidoId);
    if (!inicial) throw new ErrorDeDominio('CONVOCATORIA_NO_ENCONTRADA');
    await this.repo.bloquearConvocatoria(trx, tenantId, inicial.id);
    const convocatoria = await this.repo.buscarConvocatoria(trx, tenantId, e.contenidoId);
    if (!convocatoria) throw new ErrorDeDominio('CONVOCATORIA_NO_ENCONTRADA');
    await this.validarInscripcionPosible(trx, tenantId, convocatoria, e.tipoInscripto);

    let profesionalId: string | null = null;
    let nombreCompleto: string;
    let email: string | null;
    let telefono: string | null;

    if (e.tipoInscripto === 'matriculado') {
      if (!e.profesionalId) throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'Falta profesionalId');
      if (e.nombreCompleto !== undefined || e.email !== undefined || e.telefono !== undefined) {
        throw new ErrorDeDominio(
          'SOLICITUD_INVALIDA',
          'Para matriculados los datos se derivan del legajo',
        );
      }
      const datos = await this.repo.datosProfesional(trx, tenantId, e.profesionalId);
      if (!datos) throw new ErrorDeDominio('REFERENCIA_INVALIDA', 'Profesional inexistente');
      profesionalId = e.profesionalId;
      nombreCompleto = datos.nombreCompleto;
      email = normalizarEmail(datos.email ?? undefined);
      telefono = normalizarTelefono(datos.telefono ?? undefined);
    } else {
      if (e.profesionalId) {
        throw new ErrorDeDominio(
          'SOLICITUD_INVALIDA',
          'profesionalId solo corresponde a inscriptos matriculados',
        );
      }
      if (!e.nombreCompleto) {
        throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'Falta el nombre del inscripto');
      }
      nombreCompleto = normalizarNombre(e.nombreCompleto);
      email = normalizarEmail(e.email);
      telefono = normalizarTelefono(e.telefono);
    }
    this.validarContacto(email, telefono);

    const creada = await this.repo.insertarInscripcion(trx, tenantId, {
      convocatoriaId: convocatoria.id,
      cursoTitulo: contenido.titulo,
      tipoInscripto: e.tipoInscripto,
      profesionalId,
      nombreCompleto,
      email,
      telefono,
      registradaPor: e.userId,
    });
    await this.auditoria.registrar(trx, {
      accion: 'inscripcion.crear',
      recursoTipo: 'inscripcion',
      recursoId: creada.id,
      detalle: { tipoInscripto: creada.tipoInscripto },
    });
    return creada;
  }

  async inscribirManual(
    contenidoId: string,
    dto: InscripcionManualDto,
  ): Promise<InscripcionEntidad> {
    this.exigirAlcanceInstitucional('inscripcion.crear');
    const sesion = contextoRequest.requerirSesion();
    return this.runner.runEnTenant((trx) =>
      this.completarYRegistrarInscripcion(trx, sesion.tenant.id, {
        contenidoId,
        tipoInscripto: dto.tipoInscripto,
        profesionalId: dto.profesionalId,
        nombreCompleto: dto.nombreCompleto,
        email: dto.email,
        telefono: dto.telefono,
        userId: sesion.userId,
        exigirPublicado: false,
      }),
    );
  }

  async autoinscribir(contenidoId: string): Promise<InscripcionEntidad> {
    const { profesionalId, userId } = this.exigirProfesionalVinculado();
    const sesion = contextoRequest.requerirSesion();
    return this.runner.runEnTenant((trx) =>
      this.completarYRegistrarInscripcion(trx, sesion.tenant.id, {
        contenidoId,
        tipoInscripto: 'matriculado',
        profesionalId,
        userId,
        exigirPublicado: true,
      }),
    );
  }

  async listarInscripcionesDeContenido(
    contenidoId: string,
    e: { estado?: EstadoInscripcion; limite: number; cursor?: string },
  ): Promise<Pagina<InscripcionEntidad>> {
    this.exigirAlcanceInstitucional('inscripcion.leer');
    const sesion = contextoRequest.requerirSesion();
    return this.runner.runEnTenant(async (trx) => {
      // Tesorería puede leer inscripciones aunque no tenga lectura administrativa
      // de contenidos: la existencia de la convocatoria ya prueba que es un curso.
      const filas = await this.repo.listarInscripciones(trx, sesion.tenant.id, {
        contenidoId,
        estado: e.estado,
        limite: e.limite + 1,
        cursor: this.decodificarCursor(e.cursor),
      });
      return this.pagina(filas, e.limite, (i) => i.registradaEn);
    });
  }

  async listarInscripcionesPropias(e: {
    limite: number;
    cursor?: string;
  }): Promise<Pagina<InscripcionEntidad>> {
    const { profesionalId } = this.exigirProfesionalVinculado();
    const sesion = contextoRequest.requerirSesion();
    return this.runner.runEnTenant(async (trx) => {
      const filas = await this.repo.listarInscripciones(trx, sesion.tenant.id, {
        profesionalId,
        limite: e.limite + 1,
        cursor: this.decodificarCursor(e.cursor),
      });
      return this.pagina(filas, e.limite, (i) => i.registradaEn);
    });
  }

  /**
   * Detalle con alcance general o propio (RN-3A): el profesional solo lee las
   * inscripciones de su legajo; ajena o inexistente responden el mismo 404
   * uniforme, como en turnos.
   */
  async obtenerInscripcion(id: string): Promise<InscripcionEntidad> {
    const sesion = contextoRequest.requerirSesion();
    const alcance = this.permisos.alcanceDe(sesion.roles, 'inscripcion.leer');
    if (alcance !== 'si' && alcance !== 'propio') throw new ErrorDeDominio('SIN_PERMISO');
    return this.runner.runEnTenant(async (trx) => {
      const inscripcion = await this.repo.buscarInscripcion(trx, sesion.tenant.id, id);
      const propio = alcance !== 'si';
      if (propio && !sesion.profesionalId) throw new ErrorDeDominio('PROFESIONAL_NO_VINCULADO');
      if (!inscripcion || (propio && inscripcion.profesionalId !== sesion.profesionalId)) {
        throw new ErrorDeDominio('NO_ENCONTRADO');
      }
      return inscripcion;
    });
  }

  async resumenInscripciones(contenidoId: string): Promise<ResumenInscripcionesEntidad> {
    this.exigirAlcanceInstitucional('inscripcion.leer');
    const sesion = contextoRequest.requerirSesion();
    return this.runner.runEnTenant(async (trx) => {
      await this.contenidoCurso(trx, sesion.tenant.id, contenidoId);
      const convocatoria = await this.repo.buscarConvocatoria(trx, sesion.tenant.id, contenidoId);
      if (!convocatoria) throw new ErrorDeDominio('NO_ENCONTRADO');
      const conteos = await this.repo.resumenInscripciones(trx, sesion.tenant.id, convocatoria.id);
      const ocupadas = conteos.registradas + conteos.confirmadas;
      return {
        convocatoriaId: convocatoria.id,
        cupo: convocatoria.cupo,
        ocupadas,
        disponibles: convocatoria.cupo === null ? null : Math.max(convocatoria.cupo - ocupadas, 0),
        ...conteos,
      };
    });
  }

  async actualizarInscripcion(id: string, dto: InscripcionCambiosDto): Promise<InscripcionEntidad> {
    const sesion = contextoRequest.requerirSesion();
    if (dto.estado === 'confirmada' && dto.motivoCancelacion) {
      throw new ErrorDeDominio(
        'SOLICITUD_INVALIDA',
        'El motivo de cancelación solo aplica al estado cancelada',
      );
    }
    return this.runner.runEnTenant(async (trx) => {
      const antes = await this.repo.buscarInscripcion(trx, sesion.tenant.id, id, {
        paraActualizar: true,
      });
      if (!antes) throw new ErrorDeDominio('NO_ENCONTRADO');
      if (antes.estado === 'cancelada') throw new ErrorDeDominio('TRANSICION_INVALIDA');
      if (antes.estado !== dto.estado) {
        await this.repo.actualizarEstadoInscripcion(
          trx,
          sesion.tenant.id,
          id,
          dto.estado,
          dto.motivoCancelacion?.trim() || null,
        );
        await this.auditoria.registrar(trx, {
          accion: 'inscripcion.actualizar',
          recursoTipo: 'inscripcion',
          recursoId: id,
          antes: { estado: antes.estado },
          despues: { estado: dto.estado },
        });
      }
      const despues = await this.repo.buscarInscripcion(trx, sesion.tenant.id, id);
      if (!despues) throw new ErrorDeDominio('ERROR_INTERNO');
      return despues;
    });
  }

  async registrarCobro(id: string, dto: CobroInscripcionDto): Promise<ComprobanteInternoEntidad> {
    const sesion = contextoRequest.requerirSesion();
    return this.runner.runEnTenant(async (trx) => {
      const inscripcion = await this.repo.buscarInscripcion(trx, sesion.tenant.id, id, {
        paraActualizar: true,
      });
      if (!inscripcion) throw new ErrorDeDominio('NO_ENCONTRADO');
      if (inscripcion.estado === 'cancelada') {
        throw new ErrorDeDominio('ESTADO_INVALIDO', 'No se cobra una inscripción cancelada');
      }
      if (inscripcion.costo === null) {
        throw new ErrorDeDominio('ESTADO_INVALIDO', 'La convocatoria es gratuita');
      }
      if (inscripcion.movimientoId || inscripcion.comprobante) {
        throw new ErrorDeDominio('COBRO_YA_REGISTRADO');
      }
      const movimientoId = await this.repo.insertarMovimientoInscripcion(trx, sesion.tenant.id, {
        inscripcionId: id,
        monto: inscripcion.costo,
        registradoPor: sesion.userId,
      });
      await this.repo.marcarCobroInscripcion(trx, sesion.tenant.id, id, movimientoId);
      await this.repo.insertarComprobante(trx, sesion.tenant.id, {
        inscripcionId: id,
        movimientoId,
        nombreInscripto: inscripcion.nombreCompleto,
        cursoTitulo: inscripcion.cursoTitulo,
        monto: inscripcion.costo,
        medioPago: normalizarNombre(dto.medioPago),
      });
      const cobrada = await this.repo.buscarInscripcion(trx, sesion.tenant.id, id);
      if (!cobrada?.comprobante) throw new ErrorDeDominio('ERROR_INTERNO');
      await this.auditoria.registrar(trx, {
        accion: 'inscripcion.cobrar',
        recursoTipo: 'inscripcion',
        recursoId: id,
        detalle: { comprobanteId: cobrada.comprobante.id },
      });
      return cobrada.comprobante;
    });
  }
}
