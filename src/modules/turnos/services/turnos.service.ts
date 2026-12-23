import { Injectable } from '@nestjs/common';
import { contextoRequest, Sesion } from '../../../common/contexto/contexto-request';
import { ErrorDeDominio } from '../../../common/errors/error-de-dominio';
import { CursorService } from '../../../common/pagination/cursor.service';
import { Pagina } from '../../../common/pagination/pagina';
import { TransactionRunner } from '../../../database/transaction-runner';
import { Trx } from '../../../database/db-driver';
import { AuditoriaService } from '../../auditoria/auditoria.service';
import {
  EstadoTurno,
  HuecoEntidad,
  PacienteProfesionalResumenEntidad,
  ProfesionalAgendaEntidad,
  ReservaConfirmadaEntidad,
  TurnoAgendaEntidad,
} from '../entities/agenda.entity';
import { TurnosRepository } from '../repositories/turnos.repository';
import { ErrorAgenda } from '../errores/error-agenda';

const VENTANA_DIAS = 15;
const DIA_MS = 24 * 60 * 60 * 1000;

/** RN-2.5: tipo en mayúsculas; para DNI solo dígitos, 7 u 8, sin puntos. */
function normalizarDocumento(e: { documentoTipo?: string; documentoNumero: string }): {
  tipo: string;
  numero: string;
} {
  const tipo = (e.documentoTipo ?? 'DNI').trim().toUpperCase();
  if (!/^[A-Z_]{1,30}$/.test(tipo))
    throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'documentoTipo inválido');
  const numero =
    tipo === 'DNI' ? e.documentoNumero.replace(/[.\s]/g, '') : e.documentoNumero.trim();
  if (tipo === 'DNI' && !/^[0-9]{7,8}$/.test(numero))
    throw new ErrorDeDominio(
      'SOLICITUD_INVALIDA',
      'El DNI admite solo dígitos: 7 u 8, sin puntos ni espacios',
    );
  if (numero.length === 0)
    throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'documentoNumero no puede quedar vacío');
  return { tipo, numero };
}

/** E.164 después de quitar espacios y guiones. */
function normalizarTelefono(telefono?: string): string | null {
  if (telefono === undefined) return null;
  const t = telefono.replace(/[\s-]/g, '');
  if (!/^\+[1-9][0-9]{7,14}$/.test(t))
    throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'telefono debe tener formato E.164');
  return t;
}

function instante(valor: string, campo: string): Date {
  const d = new Date(valor);
  if (Number.isNaN(d.getTime()))
    throw new ErrorDeDominio('SOLICITUD_INVALIDA', `${campo} no es un instante válido`);
  return d;
}

function sumarDias(fecha: string, dias: number): string {
  const d = new Date(`${fecha}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

function diferenciaDias(hasta: string, desde: string): number {
  return Math.round((Date.parse(`${hasta}T00:00:00Z`) - Date.parse(`${desde}T00:00:00Z`)) / DIA_MS);
}

function recordatorios(
  inicioMs: number,
  ahoraMs: number,
): { r24: string | null; r2: string | null } {
  const r24 = inicioMs - 24 * 60 * 60 * 1000;
  const r2 = inicioMs - 2 * 60 * 60 * 1000;
  return {
    r24: r24 > ahoraMs ? new Date(r24).toISOString() : null,
    r2: r2 > ahoraMs ? new Date(r2).toISOString() : null,
  };
}

@Injectable()
export class TurnosService {
  constructor(
    private readonly runner: TransactionRunner,
    private readonly repo: TurnosRepository,
    private readonly auditoria: AuditoriaService,
    private readonly cursor: CursorService,
  ) {}

  /** Slug desconocido o inexistente: mismo 404 que cualquier recurso inexistente. */
  private async tenantIdPublico(trx: Trx, slug: string): Promise<string> {
    const tenantId = await this.repo.tenantIdPorSlug(trx, slug);
    if (!tenantId) throw new ErrorDeDominio('NO_ENCONTRADO');
    return tenantId;
  }

  /** Slug → tenant en control plane; la consulta corre con runEnTenantId. */
  private tenantIdResuelto(slug: string): Promise<string> {
    return this.runner.runSinTenant((trx) => this.tenantIdPublico(trx, slug));
  }

  /**
   * El actor necesita un legajo profesional vinculado. Sin rol o sin legajo
   * responde PROFESIONAL_NO_VINCULADO (403 tolerado por la matriz para los
   * alcances «propio» que el guard deja pasar, como paciente con turno.leer).
   */
  private profesionalDeSesion(sesion: Sesion): string {
    if (!sesion.roles.includes('profesional') || !sesion.profesionalId)
      throw new ErrorDeDominio('PROFESIONAL_NO_VINCULADO');
    return sesion.profesionalId;
  }

  /** Alcance del permiso turno.leer en los roles efectivos de la sesión. */
  private alcanceLectura(sesion: Sesion): 'si' | 'propio' {
    const p = sesion.permisos?.find((x) => x.codigo === 'turno.leer');
    return p?.alcance === 'si' ? 'si' : 'propio';
  }

  /** Fecha tenant-local de un valor que ya es fecha o instante ISO 8601. */
  private async fechaLocal(trx: Trx, tenantId: string, valor: string): Promise<string> {
    if (/^\d{4}-\d{2}-\d{2}$/.test(valor)) return valor;
    const ctx = await this.repo.contextoTemporal(trx, tenantId, valor);
    return ctx.fechaInstante as string;
  }

  /** RN-2.2: la ventana admitida es [hoy, hoy+15] en la zona del tenant. */
  private validarVentanaConsulta(hoy: string, fechaDesde: string, fechaHasta: string): void {
    const limite = sumarDias(hoy, VENTANA_DIAS);
    if (
      fechaDesde < hoy ||
      fechaHasta > limite ||
      fechaDesde > fechaHasta ||
      diferenciaDias(fechaHasta, fechaDesde) > VENTANA_DIAS
    )
      throw new ErrorDeDominio(
        'SOLICITUD_INVALIDA',
        'La ventana de consulta debe ir de hoy a hoy + 15 días',
      );
  }

  /**
   * RN-2.2 aplicado a un instante de turno: la fecha tenant-local tiene que
   * caer en [hoy, hoy+15] y el hueco tiene que ser futuro.
   */
  private validarInstanteReservable(
    ctx: { hoy: string; ahora: string; fechaInstante: string | null },
    inicioMs: number,
  ): void {
    const limite = sumarDias(ctx.hoy, VENTANA_DIAS);
    if (!ctx.fechaInstante || ctx.fechaInstante < ctx.hoy || ctx.fechaInstante > limite)
      throw new ErrorAgenda('FUERA_DE_HORARIO');
    if (inicioMs <= Date.parse(ctx.ahora)) throw new ErrorAgenda('FUERA_DE_HORARIO');
  }

  /** RN-2.3: [inicio, fin) tiene que ser exactamente un hueco calculado libre. */
  private async validarHuecoExacto(
    trx: Trx,
    tenantId: string,
    profesionalId: string,
    inicioIso: string,
    finIso: string,
  ): Promise<void> {
    const huecos = await this.repo.disponibilidad(trx, tenantId, profesionalId, inicioIso, finIso);
    if (!huecos.some((h) => h.inicio === inicioIso && h.fin === finIso))
      throw new ErrorAgenda('FUERA_DE_HORARIO');
  }

  // ── Fichas públicas por slug ──────────────────────────────────────────

  /** HU-2.1: solo habilitados con agenda; payload mínimo id + nombreCompleto. */
  async profesionalesPublicos(e: {
    tenantSlug: string;
  }): Promise<Pagina<ProfesionalAgendaEntidad>> {
    const tenantId = await this.tenantIdResuelto(e.tenantSlug);
    const datos = await this.runner.runEnTenantId(tenantId, (trx) =>
      this.repo.profesionalesConAgenda(trx),
    );
    return { datos, siguienteCursor: null };
  }

  /** HU-2.2: huecos libres de la ventana; 404 si no existe o no tiene agenda. */
  async disponibilidadPublica(e: {
    tenantSlug: string;
    profesionalId: string;
    desde: string;
    hasta: string;
  }): Promise<{ zonaHoraria: string; huecos: HuecoEntidad[] }> {
    const tenantId = await this.tenantIdResuelto(e.tenantSlug);
    return this.runner.runEnTenantId(tenantId, async (trx) => {
      const ctx = await this.repo.contextoTemporal(trx, tenantId);
      const fechaDesde = await this.fechaLocal(trx, tenantId, e.desde);
      const fechaHasta = await this.fechaLocal(trx, tenantId, e.hasta);
      this.validarVentanaConsulta(ctx.hoy, fechaDesde, fechaHasta);
      const profesional = await this.repo.profesionalConAgenda(trx, e.profesionalId);
      if (!profesional) throw new ErrorDeDominio('NO_ENCONTRADO');
      const huecos = await this.repo.disponibilidad(
        trx,
        tenantId,
        e.profesionalId,
        e.desde,
        e.hasta,
      );
      return { zonaHoraria: ctx.zona, huecos };
    });
  }

  /**
   * HU-2.3/RN-2.3/2.5/2.8/2.13: el intervalo tiene que coincidir con un hueco
   * libre exacto; el tope por documento y la exclusión gist completan la
   * concurrencia; los recordatorios solo se programan si quedan en el futuro.
   */
  async reservar(e: {
    tenantSlug: string;
    profesionalId: string;
    documentoTipo?: string;
    documentoNumero: string;
    nombreCompleto?: string;
    telefono?: string;
    inicio: string;
    fin: string;
  }): Promise<ReservaConfirmadaEntidad> {
    const documento = normalizarDocumento(e);
    const telefono = normalizarTelefono(e.telefono);
    const nombreCompleto = e.nombreCompleto?.trim() || null;
    const inicio = instante(e.inicio, 'inicio');
    const fin = instante(e.fin, 'fin');
    if (inicio.getTime() >= fin.getTime())
      throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'inicio debe ser anterior a fin');
    const inicioIso = inicio.toISOString();
    const finIso = fin.toISOString();
    const tenantId = await this.tenantIdResuelto(e.tenantSlug);
    return this.runner.runEnTenantId(tenantId, async (trx) => {
      const profesional = await this.repo.profesionalConAgenda(trx, e.profesionalId);
      if (!profesional) throw new ErrorDeDominio('NO_ENCONTRADO');
      const ctx = await this.repo.contextoTemporal(trx, tenantId, inicioIso);
      this.validarInstanteReservable(ctx, inicio.getTime());
      if (await this.repo.existeOcupacion(trx, tenantId, e.profesionalId, inicioIso, finIso))
        throw new ErrorAgenda('TURNO_SUPERPUESTO');
      await this.validarHuecoExacto(trx, tenantId, e.profesionalId, inicioIso, finIso);
      const tope = await this.repo.topeTurnosPorDocumento(trx);
      const activos = await this.repo.turnosActivosDeDocumento(
        trx,
        documento.tipo,
        documento.numero,
      );
      if (activos >= tope) throw new ErrorAgenda('TOPE_DE_TURNOS');
      const rec = recordatorios(inicio.getTime(), Date.parse(ctx.ahora));
      const turnoId = await this.repo.reservarTurno(trx, {
        profesionalId: e.profesionalId,
        documentoTipo: documento.tipo,
        documentoNumero: documento.numero,
        nombreCompleto,
        telefono,
        inicio: inicioIso,
        fin: finIso,
        origen: 'web',
        recordatorio24hEn: rec.r24,
        recordatorio2hEn: rec.r2,
      });
      await this.auditoria.registrar(trx, {
        accion: 'turno.crear',
        recursoTipo: 'turno',
        recursoId: turnoId,
        detalle: {
          inicio: inicioIso,
          fin: finIso,
          profesionalId: e.profesionalId,
          origen: 'web',
        },
      });
      return { turnoId, inicio: inicioIso, fin: finIso, estado: 'nuevo', profesional };
    });
  }

  // ── Agenda autenticada (profesional / presidencia / secretaria) ───────

  /**
   * HU-2.6/RN-2.27: profesional ve solo los suyos; presidencia y secretaria
   * ven todos o filtran por profesionalId ajeno (solo lectura).
   */
  async listar(e: {
    profesionalId?: string;
    desde?: string;
    hasta?: string;
    estado?: EstadoTurno;
    limite: number;
    cursor?: string;
  }): Promise<Pagina<TurnoAgendaEntidad>> {
    const sesion = contextoRequest.requerirSesion();
    const profesionalId =
      this.alcanceLectura(sesion) === 'si'
        ? (e.profesionalId ?? null)
        : this.profesionalDeSesion(sesion);
    if (e.desde && e.hasta && new Date(e.desde).getTime() > new Date(e.hasta).getTime())
      throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'desde no puede ser posterior a hasta');
    return this.runner.runEnTenant(async (trx) => {
      const decodificado = e.cursor ? this.cursor.decodificar(e.cursor) : null;
      const filas = await this.repo.turnos(trx, sesion.tenant.id, {
        profesionalId,
        estado: e.estado ?? null,
        desde: e.desde ?? null,
        hasta: e.hasta ?? null,
        despuesInicio: decodificado?.k ?? null,
        despuesId: decodificado?.id ?? null,
        limite: e.limite + 1,
      });
      const hayMas = filas.length > e.limite;
      const datos = hayMas ? filas.slice(0, e.limite) : filas;
      const ultimo = datos[datos.length - 1];
      return {
        datos,
        siguienteCursor: hayMas && ultimo ? this.cursor.codificar(ultimo.inicio, ultimo.id) : null,
      };
    });
  }

  /** Detalle: mismo alcance que la lista; ajeno/inexistente → 404 uniforme. */
  async obtener(turnoId: string): Promise<TurnoAgendaEntidad> {
    const sesion = contextoRequest.requerirSesion();
    const profesionalId =
      this.alcanceLectura(sesion) === 'si' ? null : this.profesionalDeSesion(sesion);
    return this.runner.runEnTenant(async (trx) => {
      const turno = await this.repo.turnoPorId(trx, sesion.tenant.id, turnoId, profesionalId);
      if (!turno) throw new ErrorDeDominio('NO_ENCONTRADO');
      return turno;
    });
  }

  /**
   * Alta manual autenticada. A diferencia de la reserva pública no exige hueco
   * exacto ni aplica el tope de autoservicio: sigue valiendo futuro, exclusión
   * de ocupaciones y registro de auditoría. `reservado` no se usa como estado
   * inicial porque RN-2.9 arranca todo turno en `nuevo`; puede crearse ya
   * confirmado ejecutando la transición dentro de la misma transacción.
   */
  async crearManual(e: {
    documentoTipo?: string;
    documentoNumero: string;
    nombreCompleto?: string;
    telefono?: string;
    inicio: string;
    fin: string;
    estadoInicial?: 'nuevo' | 'confirmado';
  }): Promise<TurnoAgendaEntidad> {
    const sesion = contextoRequest.requerirSesion();
    const profesionalId = this.profesionalDeSesion(sesion);
    const documento = normalizarDocumento(e);
    const telefono = normalizarTelefono(e.telefono);
    const nombreCompleto = e.nombreCompleto?.trim() || null;
    const inicio = instante(e.inicio, 'inicio');
    const fin = instante(e.fin, 'fin');
    if (inicio.getTime() >= fin.getTime())
      throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'inicio debe ser anterior a fin');
    const inicioIso = inicio.toISOString();
    const finIso = fin.toISOString();
    const estadoInicial = e.estadoInicial ?? 'nuevo';
    return this.runner.runEnTenant(async (trx) => {
      const ctx = await this.repo.contextoTemporal(trx, sesion.tenant.id, inicioIso);
      if (inicio.getTime() <= Date.parse(ctx.ahora)) throw new ErrorAgenda('FUERA_DE_HORARIO');
      if (await this.repo.existeOcupacion(trx, sesion.tenant.id, profesionalId, inicioIso, finIso))
        throw new ErrorAgenda('TURNO_SUPERPUESTO');
      const pacienteConocido = await this.repo.pacienteConTurnosProfesional(trx, sesion.tenant.id, {
        profesionalId,
        documentoTipo: documento.tipo,
        documentoNumero: documento.numero,
      });
      if (!pacienteConocido && !nombreCompleto)
        throw new ErrorDeDominio(
          'SOLICITUD_INVALIDA',
          'nombreCompleto es obligatorio para un paciente nuevo',
        );
      const rec = recordatorios(inicio.getTime(), Date.parse(ctx.ahora));
      const turnoId = await this.repo.reservarTurno(trx, {
        profesionalId,
        documentoTipo: documento.tipo,
        documentoNumero: documento.numero,
        nombreCompleto,
        telefono,
        inicio: inicioIso,
        fin: finIso,
        origen: 'admin',
        recordatorio24hEn: rec.r24,
        recordatorio2hEn: rec.r2,
      });
      if (estadoInicial === 'confirmado') {
        const confirmado = await this.repo.confirmarTurno(trx, turnoId);
        if (!confirmado) throw new ErrorAgenda('TRANSICION_INVALIDA');
      }
      await this.auditoria.registrar(trx, {
        accion: 'turno.crear',
        recursoTipo: 'turno',
        recursoId: turnoId,
        detalle: {
          inicio: inicioIso,
          fin: finIso,
          profesionalId,
          origen: 'admin',
          estadoInicial,
        },
      });
      return this.turnoPropio(trx, sesion.tenant.id, turnoId, profesionalId);
    });
  }

  /** Turnos que un paciente comparte con el profesional del contexto (HU-2.9). */
  async turnosDePaciente(
    pacienteId: string,
    e: { limite: number; cursor?: string },
  ): Promise<Pagina<TurnoAgendaEntidad>> {
    const sesion = contextoRequest.requerirSesion();
    const profesionalId = this.profesionalDeSesion(sesion);
    return this.runner.runEnTenant(async (trx) => {
      const decodificado = e.cursor ? this.cursor.decodificar(e.cursor) : null;
      const filas = await this.repo.turnos(trx, sesion.tenant.id, {
        profesionalId,
        pacienteId,
        despuesInicio: decodificado?.k ?? null,
        despuesId: decodificado?.id ?? null,
        limite: e.limite + 1,
      });
      const hayMas = filas.length > e.limite;
      const datos = hayMas ? filas.slice(0, e.limite) : filas;
      const ultimo = datos[datos.length - 1];
      return {
        datos,
        siguienteCursor: hayMas && ultimo ? this.cursor.codificar(ultimo.inicio, ultimo.id) : null,
      };
    });
  }

  /**
   * Listado propio de pacientes: solo quienes ya comparten agenda con el
   * profesional de la sesión. El orden alfabético normalizado (nombre visible o
   * documento como fallback) es estable para la paginación por cursor.
   */
  async pacientesProfesional(e: {
    q?: string;
    limite: number;
    cursor?: string;
  }): Promise<Pagina<PacienteProfesionalResumenEntidad>> {
    const sesion = contextoRequest.requerirSesion();
    const profesionalId = this.profesionalDeSesion(sesion);
    return this.runner.runEnTenant(async (trx) => {
      const decodificado = e.cursor ? this.cursor.decodificar(e.cursor) : null;
      const filas = await this.repo.pacientesProfesional(trx, sesion.tenant.id, {
        profesionalId,
        q: e.q?.trim() || null,
        despuesOrden: decodificado?.k ?? null,
        despuesId: decodificado?.id ?? null,
        limite: e.limite + 1,
      });
      const hayMas = filas.length > e.limite;
      const datos = hayMas ? filas.slice(0, e.limite) : filas;
      const ultimo = datos[datos.length - 1];
      return {
        datos,
        siguienteCursor: hayMas && ultimo ? this.cursor.codificar(ultimo.orden, ultimo.id) : null,
      };
    });
  }

  /** El turno existe y pertenece al profesional de la sesión; else 404. */
  private async turnoPropio(trx: Trx, tenantId: string, turnoId: string, profesionalId: string) {
    const turno = await this.repo.turnoPorId(trx, tenantId, turnoId, profesionalId);
    if (!turno) throw new ErrorDeDominio('NO_ENCONTRADO');
    return turno;
  }

  /** RN-2.9: nuevo → confirmado. */
  async confirmar(turnoId: string): Promise<TurnoAgendaEntidad> {
    const sesion = contextoRequest.requerirSesion();
    const profesionalId = this.profesionalDeSesion(sesion);
    return this.runner.runEnTenant(async (trx) => {
      const antes = await this.turnoPropio(trx, sesion.tenant.id, turnoId, profesionalId);
      const ok = await this.repo.confirmarTurno(trx, turnoId);
      if (!ok) throw new ErrorAgenda('TRANSICION_INVALIDA');
      await this.auditoria.registrar(trx, {
        accion: 'turno.confirmar',
        recursoTipo: 'turno',
        recursoId: turnoId,
        detalle: {
          estadoAnterior: antes.estado,
          estadoNuevo: 'confirmado',
          inicio: antes.inicio,
          fin: antes.fin,
        },
      });
      const despues = await this.turnoPropio(trx, sesion.tenant.id, turnoId, profesionalId);
      return despues;
    });
  }

  /** RN-2.9: libera el hueco y anula los recordatorios pendientes. */
  async cancelar(turnoId: string): Promise<TurnoAgendaEntidad> {
    const sesion = contextoRequest.requerirSesion();
    const profesionalId = this.profesionalDeSesion(sesion);
    return this.runner.runEnTenant(async (trx) => {
      const antes = await this.turnoPropio(trx, sesion.tenant.id, turnoId, profesionalId);
      const ok = await this.repo.cancelarTurno(trx, turnoId);
      if (!ok) throw new ErrorAgenda('TRANSICION_INVALIDA');
      await this.auditoria.registrar(trx, {
        accion: 'turno.cancelar',
        recursoTipo: 'turno',
        recursoId: turnoId,
        detalle: {
          estadoAnterior: antes.estado,
          estadoNuevo: 'cancelado',
          inicio: antes.inicio,
          fin: antes.fin,
        },
      });
      const despues = await this.turnoPropio(trx, sesion.tenant.id, turnoId, profesionalId);
      return despues;
    });
  }

  /**
   * HU-2.8/RN-2.10: el destino tiene que ser un hueco libre dentro de la
   * ventana; vuelve a 'nuevo' y recalcula los recordatorios. La ocupación del
   * propio turno no cuenta para el solape del destino.
   */
  async reprogramar(
    turnoId: string,
    e: { inicio: string; fin: string },
  ): Promise<TurnoAgendaEntidad> {
    const sesion = contextoRequest.requerirSesion();
    const profesionalId = this.profesionalDeSesion(sesion);
    const inicio = instante(e.inicio, 'inicio');
    const fin = instante(e.fin, 'fin');
    if (inicio.getTime() >= fin.getTime())
      throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'inicio debe ser anterior a fin');
    const inicioIso = inicio.toISOString();
    const finIso = fin.toISOString();
    return this.runner.runEnTenant(async (trx) => {
      const antes = await this.turnoPropio(trx, sesion.tenant.id, turnoId, profesionalId);
      const ctx = await this.repo.contextoTemporal(trx, sesion.tenant.id, inicioIso);
      this.validarInstanteReservable(ctx, inicio.getTime());
      if (
        await this.repo.existeOcupacion(
          trx,
          sesion.tenant.id,
          profesionalId,
          inicioIso,
          finIso,
          turnoId,
        )
      )
        throw new ErrorAgenda('TURNO_SUPERPUESTO');
      await this.validarHuecoExacto(trx, sesion.tenant.id, profesionalId, inicioIso, finIso);
      const rec = recordatorios(inicio.getTime(), Date.parse(ctx.ahora));
      const ok = await this.repo.reprogramarTurno(trx, {
        turnoId,
        inicio: inicioIso,
        fin: finIso,
        recordatorio24hEn: rec.r24,
        recordatorio2hEn: rec.r2,
      });
      if (!ok) throw new ErrorAgenda('TRANSICION_INVALIDA');
      await this.auditoria.registrar(trx, {
        accion: 'turno.reprogramar',
        recursoTipo: 'turno',
        recursoId: turnoId,
        detalle: {
          inicioAnterior: antes.inicio,
          finAnterior: antes.fin,
          inicioNuevo: inicioIso,
          finNuevo: finIso,
        },
      });
      const despues = await this.turnoPropio(trx, sesion.tenant.id, turnoId, profesionalId);
      return despues;
    });
  }
}
