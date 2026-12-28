import { Injectable } from '@nestjs/common';
import { contextoRequest } from '../../../common/contexto/contexto-request';
import { ErrorDeDominio } from '../../../common/errors/error-de-dominio';
import { Pagina } from '../../../common/pagination/pagina';
import { CursorService } from '../../../common/pagination/cursor.service';
import { TransactionRunner } from '../../../database/transaction-runner';
import { AuditoriaService } from '../../auditoria/auditoria.service';
import { PermisosService } from '../../permisos/permisos.service';
import {
  DeclaracionJuradaEntidad,
  DeclaracionJuradaTextoEntidad,
  EstadoDeclaracion,
} from '../entities/declaracion-jurada.entity';
import {
  DeclaracionJuradaPresentacionDto,
  DeclaracionJuradaTextoAltaDto,
} from '../dto/declaracion-jurada.dto';
import { DeclaracionesJuradasRepository } from '../repositories/declaraciones-juradas.repository';

@Injectable()
export class DeclaracionesJuradasService {
  constructor(
    private readonly runner: TransactionRunner,
    private readonly repo: DeclaracionesJuradasRepository,
    private readonly cursor: CursorService,
    private readonly auditoria: AuditoriaService,
    private readonly permisos: PermisosService,
  ) {}

  /** Las lecturas institucionales no admiten el alcance propio del profesional. */
  private exigirAlcanceInstitucional(permiso: string): void {
    const sesion = contextoRequest.requerirSesion();
    const alcance = this.permisos.alcanceDe(sesion.roles, permiso);
    if (alcance !== 'si') throw new ErrorDeDominio('SIN_PERMISO');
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

  // ── Texto configurable ──────────────────────────────────────────────────

  /** El texto vigente lo lee también el profesional que debe firmarlo. */
  async obtenerTextoVigente(): Promise<DeclaracionJuradaTextoEntidad> {
    const sesion = contextoRequest.requerirSesion();
    return this.runner.runEnTenant(async (trx) => {
      const texto = await this.repo.textoVigente(trx, sesion.tenant.id);
      if (!texto) {
        throw new ErrorDeDominio(
          'CONFIGURACION_INCOMPLETA',
          'El tenant no tiene texto de declaración jurada vigente',
        );
      }
      return texto;
    });
  }

  async listarTextos(e: {
    limite: number;
    cursor?: string;
  }): Promise<Pagina<DeclaracionJuradaTextoEntidad>> {
    this.exigirAlcanceInstitucional('declaracion_jurada_texto.gestionar');
    const sesion = contextoRequest.requerirSesion();
    return this.runner.runEnTenant(async (trx) => {
      const filas = await this.repo.listarTextos(trx, sesion.tenant.id, {
        limite: e.limite + 1,
        cursor: e.cursor ? this.cursor.decodificar(e.cursor) : null,
      });
      return this.pagina(filas, e.limite, (t) => String(t.version));
    });
  }

  async crearVersionTexto(
    dto: DeclaracionJuradaTextoAltaDto,
  ): Promise<DeclaracionJuradaTextoEntidad> {
    this.exigirAlcanceInstitucional('declaracion_jurada_texto.gestionar');
    const sesion = contextoRequest.requerirSesion();
    return this.runner.runEnTenant(async (trx) => {
      const anterior = await this.repo.textoVigente(trx, sesion.tenant.id);
      const version = (await this.repo.maximaVersionTexto(trx, sesion.tenant.id)) + 1;
      const creada = await this.repo.insertarTextoVigente(trx, sesion.tenant.id, {
        version,
        texto: dto.texto.trim(),
        creadoPor: sesion.userId,
      });
      await this.auditoria.registrar(trx, {
        accion: 'declaracion_jurada_texto.crear',
        recursoTipo: 'declaracion_jurada_texto',
        recursoId: creada.id,
        antes: anterior ? { version: anterior.version, vigente: anterior.vigente } : undefined,
        despues: { version: creada.version, vigente: creada.vigente },
      });
      return creada;
    });
  }

  // ── Declaraciones firmadas ──────────────────────────────────────────────

  async listar(e: {
    profesionalId?: string;
    estado?: EstadoDeclaracion;
    limite: number;
    cursor?: string;
  }): Promise<Pagina<DeclaracionJuradaEntidad>> {
    this.exigirAlcanceInstitucional('declaracion_jurada.leer');
    const sesion = contextoRequest.requerirSesion();
    return this.runner.runEnTenant(async (trx) => {
      const filas = await this.repo.listar(trx, sesion.tenant.id, {
        profesionalId: e.profesionalId,
        estado: e.estado,
        limite: e.limite + 1,
        cursor: e.cursor ? this.cursor.decodificar(e.cursor) : null,
      });
      return this.pagina(filas, e.limite, (d) => d.aceptadaEn);
    });
  }

  /**
   * Detalle con alcance general o propio (RN-3.28): el profesional solo lee
   * sus propias declaraciones; ajena o inexistente responden el mismo 404
   * uniforme, como en turnos.
   */
  async obtener(id: string): Promise<DeclaracionJuradaEntidad> {
    const sesion = contextoRequest.requerirSesion();
    const alcance = this.permisos.alcanceDe(sesion.roles, 'declaracion_jurada.leer');
    if (alcance !== 'si' && alcance !== 'propio') throw new ErrorDeDominio('SIN_PERMISO');
    return this.runner.runEnTenant(async (trx) => {
      const fila = await this.repo.buscarPorId(trx, sesion.tenant.id, id);
      const propio = alcance !== 'si';
      if (propio && !sesion.profesionalId) throw new ErrorDeDominio('PROFESIONAL_NO_VINCULADO');
      if (!fila || (propio && fila.profesionalId !== sesion.profesionalId)) {
        throw new ErrorDeDominio('NO_ENCONTRADO');
      }
      return fila;
    });
  }

  async listarPropias(e: {
    limite: number;
    cursor?: string;
  }): Promise<Pagina<DeclaracionJuradaEntidad>> {
    const sesion = contextoRequest.requerirSesion();
    if (!sesion.profesionalId) throw new ErrorDeDominio('PROFESIONAL_NO_VINCULADO');
    const profesionalId = sesion.profesionalId;
    return this.runner.runEnTenant(async (trx) => {
      const filas = await this.repo.listar(trx, sesion.tenant.id, {
        profesionalId,
        limite: e.limite + 1,
        cursor: e.cursor ? this.cursor.decodificar(e.cursor) : null,
      });
      return this.pagina(filas, e.limite, (d) => d.aceptadaEn);
    });
  }

  /**
   * RN-3.25/RN-3.28: el propio profesional presenta y firma electrónicamente.
   * La aceptación exige el texto vigente, registra snapshot, evidencia del
   * medio (sesión autenticada + ip/user-agent) y reemplaza la vigente anterior
   * conservando el historial append-only.
   */
  async presentar(dto: DeclaracionJuradaPresentacionDto): Promise<DeclaracionJuradaEntidad> {
    const sesion = contextoRequest.requerirSesion();
    if (!sesion.profesionalId) throw new ErrorDeDominio('PROFESIONAL_NO_VINCULADO');
    const detalle = dto.detalle?.trim() || null;
    if ((dto.modalidad === 'consultorio' || dto.modalidad === 'ambos') && !detalle) {
      throw new ErrorDeDominio(
        'REGLA_DE_NEGOCIO',
        'La modalidad con consultorio exige el detalle interno del o los consultorios/localidades',
      );
    }
    const ctx = contextoRequest.obtener();
    return this.runner.runEnTenant(async (trx) => {
      const texto = await this.repo.textoVigente(trx, sesion.tenant.id);
      if (!texto) {
        throw new ErrorDeDominio(
          'CONFIGURACION_INCOMPLETA',
          'El tenant no tiene texto de declaración jurada vigente',
        );
      }
      const creada = await this.repo.presentar(trx, sesion.tenant.id, {
        profesionalId: sesion.profesionalId as string,
        textoId: texto.id,
        textoVersion: texto.version,
        textoSnapshot: texto.texto,
        modalidad: dto.modalidad,
        detalle,
        metodo: 'aceptacion_digital',
        evidencia: { ip: ctx?.ip ?? null, userAgent: ctx?.userAgent ?? null },
        usuarioId: sesion.userId,
      });
      await this.auditoria.registrar(trx, {
        accion: 'declaracion_jurada.presentar',
        recursoTipo: 'declaracion_jurada',
        recursoId: creada.id,
        despues: {
          modalidad: creada.modalidad,
          estado: creada.estado,
          textoVersion: creada.textoVersion,
        },
      });
      return creada;
    });
  }
}
