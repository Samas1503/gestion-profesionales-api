import { Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { Trx } from '../../../database/db-driver';
import { ErrorDeBaseDeDatos } from '../../../database/errores-base-de-datos';
import {
  ConversacionChatbot,
  HuecoDisponible,
  TenantActivo,
  TurnoDeTelefono,
} from '../entities/notificacion.entity';
import { fechaHoraEnZona } from '../fecha-hora';
import { NotificacionesRepository } from '../repositories/notificaciones.repository';
import {
  textoCancelado,
  textoConversacionVencida,
  textoDiaSinHuecos,
  textoDocumentoInvalido,
  textoElegirDia,
  textoElegirDiaParaMover,
  textoElegirHueco,
  textoElegirProfesional,
  textoEnlaceNoValido,
  textoHuecoOcupado,
  textoMisTurnos,
  textoOpcionInvalida,
  textoReprogramacionConfirmada,
  textoReservaConfirmada,
  textoResumenConfirmacion,
  textoSaludo,
  textoSinHuecosParaMover,
  textoSinHuecosProximos,
  textoSinProfesionales,
  textoSinTurnos,
  textoTopeTurnos,
  textoTurnoCancelado,
  textoTurnoNoCancelable,
  textoTurnoNoMovible,
} from '../textos';

const VIGENCIA_CONVERSACION_MS = 15 * 60_000; // RN-2.31: 15 min de inactividad.
const VENTANA_DIAS = 15; // RN-2.2: hoy + 15 días, sin antelación mínima.
const MAX_OPCIONES_DIAS = 8;
const MAX_OPCIONES_HUECOS = 10;

type DatosConversacion = {
  documentoTipo?: string;
  documentoNumero?: string;
  profesionalIds?: string[];
  profesionalId?: string;
  profesionalNombre?: string;
  dias?: string[];
  dia?: string;
  huecos?: HuecoDisponible[];
  inicio?: string;
  fin?: string;
  turnoId?: string;
  tokenHash?: string;
  turnoIds?: string[];
};

function sha256Texto(valor: string): string {
  return createHash('sha256').update(valor).digest('hex');
}

function normalizarDocumento(texto: string): string | null {
  const digitos = texto.replace(/\D/g, '');
  return /^[0-9]{7,8}$/.test(digitos) ? digitos : null;
}

function numeroElegido(texto: string): number | null {
  const m = /^\s*(\d+)\s*$/.exec(texto);
  if (!m) return null;
  const n = Number(m[1]);
  return Number.isInteger(n) && n >= 1 ? n : null;
}

function afirmativo(texto: string): boolean {
  return ['1', 'si', 'sí', 'confirmar', 'confirmo'].includes(texto.trim().toLowerCase());
}

/**
 * Chatbot de WhatsApp (HU-2.20, RN-2.31): máquina de estados persistida en
 * `conversaciones_chatbot` por (tenant, teléfono) — la identidad es el número
 * verificado por Meta. Flujo guiado: documento → profesional → día → hueco →
 * confirmación → `reservar_turno` con origen 'whatsapp', más gestión de turnos
 * propios del número («mis turnos», «cancelar N», «reprogramar N»).
 *
 * Las respuestas se encolan como notificaciones `chatbot` (payload {texto}) y
 * salen por el worker/proveedor: el webhook responde rápido (RN-2.17) y el
 * envío hereda los reintentos de la cola.
 */
@Injectable()
export class ChatbotService {
  constructor(private readonly repo: NotificacionesRepository) {}

  // ── Entradas ────────────────────────────────────────────────────────────

  /** Mensaje de texto entrante ya autenticado por firma y deduplicado. */
  async procesarTexto(
    trx: Trx,
    tenant: TenantActivo,
    telefono: string,
    texto: string,
  ): Promise<void> {
    const normalizado = texto.trim().toLowerCase();
    let conv = await this.repo.conversacionPorTelefono(trx, telefono);
    let vencida = false;
    if (conv && conv.expiraEn.getTime() <= Date.now()) {
      await this.repo.eliminarConversacion(trx, telefono);
      vencida = true;
      conv = null;
    }

    // «cancelar» a secas abandona cualquier flujo en cualquier paso (HU-2.20).
    if (normalizado === 'cancelar' || normalizado === 'salir') {
      if (conv) await this.repo.eliminarConversacion(trx, telefono);
      await this.responder(trx, telefono, textoCancelado);
      return;
    }

    if (normalizado === 'mis turnos') {
      await this.mostrarTurnos(trx, tenant, telefono);
      return;
    }

    if (!conv) {
      // RN-2.31: cualquier mensaje libre inicia el flujo guiado.
      if (vencida) await this.responder(trx, telefono, textoConversacionVencida);
      await this.guardar(trx, telefono, 'documento', {});
      await this.responder(trx, telefono, textoSaludo);
      return;
    }

    switch (conv.paso) {
      case 'documento':
        return this.pasoDocumento(trx, tenant, telefono, normalizado);
      case 'profesional':
        return this.pasoProfesional(trx, tenant, telefono, conv, normalizado);
      case 'dia':
        return this.pasoDia(trx, tenant, telefono, conv, normalizado, false);
      case 'hueco':
        return this.pasoHueco(trx, tenant, telefono, conv, normalizado, false);
      case 'confirmar':
        return this.pasoConfirmar(trx, tenant, telefono, conv, normalizado);
      case 'gestion':
        return this.pasoGestion(trx, tenant, telefono, conv, normalizado);
      case 'reprogramar_dia':
        return this.pasoDia(trx, tenant, telefono, conv, normalizado, true);
      case 'reprogramar_hueco':
        return this.pasoHueco(trx, tenant, telefono, conv, normalizado, true);
      case 'reprogramar_confirmar':
        return this.pasoReprogramarConfirmar(trx, tenant, telefono, conv, normalizado);
      default:
        await this.repo.eliminarConversacion(trx, telefono);
        await this.responder(trx, telefono, textoSaludo);
    }
  }

  /**
   * Click del botón «Reprogramar» de un recordatorio: el token ya fue
   * resuelto (vigente, sin usar). Se consume recién al confirmar el hueco
   * nuevo, en la misma transacción que `reprogramar_turno`.
   */
  async iniciarReprogramacion(
    trx: Trx,
    tenant: TenantActivo,
    telefono: string,
    turnoId: string,
    tokenClaro: string,
  ): Promise<void> {
    const turno = await this.repo.turnoBasico(trx, turnoId);
    if (!turno || turno.estado === 'cancelado') {
      await this.responder(trx, telefono, textoEnlaceNoValido);
      return;
    }
    const dias = await this.diasConHuecos(trx, tenant, turno.profesionalId);
    if (!dias.length) {
      await this.responder(trx, telefono, textoSinHuecosParaMover);
      return;
    }
    await this.guardar(trx, telefono, 'reprogramar_dia', {
      turnoId,
      tokenHash: sha256Texto(tokenClaro),
      profesionalId: turno.profesionalId,
      dias: dias.map((d) => d.dia),
    });
    await this.responder(trx, telefono, textoElegirDiaParaMover(dias.map((d) => d.etiqueta)));
  }

  // ── Pasos del flujo de reserva ──────────────────────────────────────────

  private async pasoDocumento(
    trx: Trx,
    tenant: TenantActivo,
    telefono: string,
    texto: string,
  ): Promise<void> {
    const documento = normalizarDocumento(texto);
    if (!documento) {
      await this.responder(trx, telefono, textoDocumentoInvalido);
      return;
    }
    const profesionales = await this.repo.profesionalesConAgenda(trx);
    if (!profesionales.length) {
      await this.repo.eliminarConversacion(trx, telefono);
      await this.responder(trx, telefono, textoSinProfesionales);
      return;
    }
    await this.guardar(trx, telefono, 'profesional', {
      documentoTipo: 'DNI',
      documentoNumero: documento,
      profesionalIds: profesionales.map((p) => p.id),
    });
    await this.responder(
      trx,
      telefono,
      textoElegirProfesional(profesionales.map((p) => p.nombreCompleto)),
    );
  }

  private async pasoProfesional(
    trx: Trx,
    tenant: TenantActivo,
    telefono: string,
    conv: ConversacionChatbot,
    texto: string,
  ): Promise<void> {
    const datos = conv.datos as DatosConversacion;
    const n = numeroElegido(texto);
    const profesionalId = n ? datos.profesionalIds?.[n - 1] : undefined;
    if (!profesionalId) {
      await this.responder(trx, telefono, textoOpcionInvalida);
      return;
    }
    const profesionales = await this.repo.profesionalesConAgenda(trx);
    const profesional = profesionales.find((p) => p.id === profesionalId);
    if (!profesional) {
      await this.responder(trx, telefono, textoOpcionInvalida);
      return;
    }
    const dias = await this.diasConHuecos(trx, tenant, profesionalId);
    if (!dias.length) {
      await this.responder(
        trx,
        telefono,
        `${profesional.nombreCompleto} no tiene horarios libres en los próximos ${VENTANA_DIAS} días. ` +
          textoElegirProfesional(profesionales.map((p) => p.nombreCompleto)),
      );
      return;
    }
    await this.guardar(trx, telefono, 'dia', {
      ...datos,
      profesionalId,
      profesionalNombre: profesional.nombreCompleto,
      dias: dias.map((d) => d.dia),
    });
    await this.responder(trx, telefono, textoElegirDia(dias.map((d) => d.etiqueta)));
  }

  /** Paso «día» compartido por reserva y reprogramación. */
  private async pasoDia(
    trx: Trx,
    tenant: TenantActivo,
    telefono: string,
    conv: ConversacionChatbot,
    texto: string,
    esReprogramacion: boolean,
  ): Promise<void> {
    const datos = conv.datos as DatosConversacion;
    const n = numeroElegido(texto);
    const dia = n ? datos.dias?.[n - 1] : undefined;
    if (!dia || !datos.profesionalId) {
      await this.responder(trx, telefono, textoOpcionInvalida);
      return;
    }
    const huecos = await this.huecosDelDia(trx, tenant, datos.profesionalId, dia);
    if (!huecos.length) {
      const dias = await this.diasConHuecos(trx, tenant, datos.profesionalId);
      if (!dias.length) {
        await this.repo.eliminarConversacion(trx, telefono);
        await this.responder(trx, telefono, textoSinHuecosProximos);
        return;
      }
      await this.guardar(trx, telefono, esReprogramacion ? 'reprogramar_dia' : 'dia', {
        ...datos,
        dias: dias.map((d) => d.dia),
      });
      await this.responder(
        trx,
        telefono,
        `${textoDiaSinHuecos}\n${textoElegirDia(dias.map((d) => d.etiqueta))}`,
      );
      return;
    }
    await this.guardar(trx, telefono, esReprogramacion ? 'reprogramar_hueco' : 'hueco', {
      ...datos,
      dia,
      huecos,
    });
    await this.responder(
      trx,
      telefono,
      textoElegirHueco(huecos.map((h) => fechaHoraEnZona(h.inicio, tenant.zonaHoraria).hora)),
    );
  }

  /** Paso «hueco» compartido: guarda la elección y pide confirmación. */
  private async pasoHueco(
    trx: Trx,
    tenant: TenantActivo,
    telefono: string,
    conv: ConversacionChatbot,
    texto: string,
    esReprogramacion: boolean,
  ): Promise<void> {
    const datos = conv.datos as DatosConversacion;
    const n = numeroElegido(texto);
    const hueco = n ? datos.huecos?.[n - 1] : undefined;
    if (!hueco) {
      await this.responder(trx, telefono, textoOpcionInvalida);
      return;
    }
    const { fecha, hora } = fechaHoraEnZona(hueco.inicio, tenant.zonaHoraria);
    await this.guardar(trx, telefono, esReprogramacion ? 'reprogramar_confirmar' : 'confirmar', {
      ...datos,
      inicio: hueco.inicio,
      fin: hueco.fin,
    });
    await this.responder(
      trx,
      telefono,
      textoResumenConfirmacion({
        fecha,
        hora,
        profesional: datos.profesionalNombre ?? 'el profesional',
      }),
    );
  }

  private async pasoConfirmar(
    trx: Trx,
    tenant: TenantActivo,
    telefono: string,
    conv: ConversacionChatbot,
    texto: string,
  ): Promise<void> {
    const datos = conv.datos as DatosConversacion;
    if (!afirmativo(texto)) {
      await this.responder(trx, telefono, textoOpcionInvalida);
      return;
    }
    const { documentoTipo = 'DNI', documentoNumero, profesionalId, inicio, fin } = datos;
    if (!documentoNumero || !profesionalId || !inicio || !fin) {
      await this.repo.eliminarConversacion(trx, telefono);
      await this.responder(trx, telefono, textoSaludo);
      return;
    }

    // RN-2.8 + RN-2.31: tope por documento, aviso sin detalle.
    const tope = await this.repo.maxTurnosActivosPorDocumento(trx);
    const propios = await this.repo.turnosDeDocumento(trx, documentoTipo, documentoNumero);
    if (propios.length >= tope) {
      await this.repo.eliminarConversacion(trx, telefono);
      await this.responder(trx, telefono, textoTopeTurnos);
      return;
    }

    // RN-2.3/HU-2.20: el hueco elegido pudo ocuparse en el ínterin.
    if (!(await this.huecoSigueLibre(trx, profesionalId, inicio, fin))) {
      await this.ofrecerHuecosActualizados(trx, tenant, telefono, conv, datos, false);
      return;
    }

    const { r24, r2 } = this.recordatorios(inicio);
    try {
      await this.repo.reservarTurno(trx, {
        profesionalId,
        documentoTipo,
        documentoNumero,
        nombreCompleto: null,
        telefono,
        inicio,
        fin,
        origen: 'whatsapp',
        recordatorio24hEn: r24,
        recordatorio2hEn: r2,
      });
    } catch (error) {
      if (error instanceof ErrorDeBaseDeDatos && error.codigo === '23P01') {
        await this.ofrecerHuecosActualizados(trx, tenant, telefono, conv, datos, false);
        return;
      }
      throw error;
    }

    await this.repo.eliminarConversacion(trx, telefono);
    const { fecha, hora } = fechaHoraEnZona(inicio, tenant.zonaHoraria);
    await this.responder(
      trx,
      telefono,
      textoReservaConfirmada({
        fecha,
        hora,
        profesional: datos.profesionalNombre ?? 'el profesional',
      }),
    );
  }

  // ── Gestión de turnos propios del número ────────────────────────────────

  private async mostrarTurnos(trx: Trx, tenant: TenantActivo, telefono: string): Promise<void> {
    const turnos = await this.repo.turnosDeTelefono(trx, telefono);
    if (!turnos.length) {
      await this.repo.eliminarConversacion(trx, telefono);
      await this.responder(trx, telefono, textoSinTurnos);
      return;
    }
    const items = turnos.map((t) => this.itemTurno(t, tenant));
    await this.guardar(trx, telefono, 'gestion', {
      turnoIds: turnos.map((t) => t.id),
      profesionalIds: turnos.map((t) => t.profesionalId),
    });
    await this.responder(trx, telefono, textoMisTurnos(items));
  }

  private async pasoGestion(
    trx: Trx,
    tenant: TenantActivo,
    telefono: string,
    conv: ConversacionChatbot,
    texto: string,
  ): Promise<void> {
    const datos = conv.datos as DatosConversacion;
    const turnoIds = datos.turnoIds ?? [];
    const cancelar = /^cancelar\s+(\d+)$/.exec(texto);
    const reprogramar = /^reprogramar\s+(\d+)$/.exec(texto);

    if (cancelar) {
      const turnoId = turnoIds[Number(cancelar[1]) - 1];
      if (!turnoId) {
        await this.responder(trx, telefono, textoOpcionInvalida);
        return;
      }
      const turnos = await this.repo.turnosDeTelefono(trx, telefono);
      const turno = turnos.find((t) => t.id === turnoId);
      const ok = await this.repo.cancelarTurno(trx, turnoId);
      await this.repo.eliminarConversacion(trx, telefono);
      if (!ok || !turno) {
        await this.responder(trx, telefono, textoTurnoNoCancelable);
        return;
      }
      const { fecha, hora } = fechaHoraEnZona(turno.inicio, tenant.zonaHoraria);
      await this.responder(
        trx,
        telefono,
        textoTurnoCancelado({ fecha, hora, profesional: turno.profesionalNombre }),
      );
      return;
    }

    if (reprogramar) {
      const idx = Number(reprogramar[1]) - 1;
      const turnoId = turnoIds[idx];
      const profesionalId = datos.profesionalIds?.[idx];
      if (!turnoId || !profesionalId) {
        await this.responder(trx, telefono, textoOpcionInvalida);
        return;
      }
      const dias = await this.diasConHuecos(trx, tenant, profesionalId);
      if (!dias.length) {
        await this.responder(trx, telefono, textoSinHuecosParaMover);
        return;
      }
      const turnos = await this.repo.turnosDeTelefono(trx, telefono);
      const turno = turnos.find((t) => t.id === turnoId);
      await this.guardar(trx, telefono, 'reprogramar_dia', {
        turnoId,
        profesionalId,
        profesionalNombre: turno?.profesionalNombre,
        dias: dias.map((d) => d.dia),
      });
      await this.responder(trx, telefono, textoElegirDiaParaMover(dias.map((d) => d.etiqueta)));
      return;
    }

    await this.responder(trx, telefono, textoOpcionInvalida);
  }

  // ── Reprogramación (botón del recordatorio o «reprogramar N») ────────────

  private async pasoReprogramarConfirmar(
    trx: Trx,
    tenant: TenantActivo,
    telefono: string,
    conv: ConversacionChatbot,
    texto: string,
  ): Promise<void> {
    const datos = conv.datos as DatosConversacion;
    if (!afirmativo(texto)) {
      await this.responder(trx, telefono, textoOpcionInvalida);
      return;
    }
    const { turnoId, tokenHash, profesionalId, inicio, fin } = datos;
    if (!turnoId || !profesionalId || !inicio || !fin) {
      await this.repo.eliminarConversacion(trx, telefono);
      await this.responder(trx, telefono, textoEnlaceNoValido);
      return;
    }

    if (!(await this.huecoSigueLibre(trx, profesionalId, inicio, fin))) {
      await this.ofrecerHuecosActualizados(trx, tenant, telefono, conv, datos, true);
      return;
    }

    // El token del botón se consume recién acá: un click repetido o vencido no
    // puede mover el turno dos veces (HU-2.11, RN-2.18).
    if (tokenHash && !(await this.repo.consumirAccion(trx, tokenHash))) {
      await this.repo.eliminarConversacion(trx, telefono);
      await this.responder(trx, telefono, textoEnlaceNoValido);
      return;
    }

    const { r24, r2 } = this.recordatorios(inicio);
    let ok: boolean;
    try {
      ok = await this.repo.reprogramarTurno(trx, {
        turnoId,
        inicio,
        fin,
        recordatorio24hEn: r24,
        recordatorio2hEn: r2,
      });
    } catch (error) {
      if (error instanceof ErrorDeBaseDeDatos && error.codigo === '23P01') {
        await this.ofrecerHuecosActualizados(trx, tenant, telefono, conv, datos, true);
        return;
      }
      throw error;
    }
    await this.repo.eliminarConversacion(trx, telefono);
    if (!ok) {
      await this.responder(trx, telefono, textoTurnoNoMovible);
      return;
    }
    const { fecha, hora } = fechaHoraEnZona(inicio, tenant.zonaHoraria);
    await this.responder(
      trx,
      telefono,
      textoReprogramacionConfirmada({
        fecha,
        hora,
        profesional: datos.profesionalNombre ?? 'el profesional',
      }),
    );
  }

  // ── Helpers ─────────────────────────────────────────────────────────────

  private async ofrecerHuecosActualizados(
    trx: Trx,
    tenant: TenantActivo,
    telefono: string,
    conv: ConversacionChatbot,
    datos: DatosConversacion,
    esReprogramacion: boolean,
  ): Promise<void> {
    const huecos =
      datos.dia && datos.profesionalId
        ? await this.huecosDelDia(trx, tenant, datos.profesionalId, datos.dia)
        : [];
    if (!huecos.length) {
      const dias = datos.profesionalId
        ? await this.diasConHuecos(trx, tenant, datos.profesionalId)
        : [];
      if (!dias.length) {
        await this.repo.eliminarConversacion(trx, telefono);
        await this.responder(trx, telefono, textoSinHuecosProximos);
        return;
      }
      await this.guardar(trx, telefono, esReprogramacion ? 'reprogramar_dia' : 'dia', {
        ...datos,
        dias: dias.map((d) => d.dia),
        huecos: undefined,
        inicio: undefined,
        fin: undefined,
      });
      await this.responder(
        trx,
        telefono,
        `${textoDiaSinHuecos}\n${textoElegirDia(dias.map((d) => d.etiqueta))}`,
      );
      return;
    }
    await this.guardar(trx, telefono, esReprogramacion ? 'reprogramar_hueco' : 'hueco', {
      ...datos,
      huecos,
      inicio: undefined,
      fin: undefined,
    });
    await this.responder(
      trx,
      telefono,
      textoHuecoOcupado(huecos.map((h) => fechaHoraEnZona(h.inicio, tenant.zonaHoraria).hora)),
    );
  }

  /** Días con al menos un hueco libre dentro de la ventana de 15 días. */
  private async diasConHuecos(
    trx: Trx,
    tenant: TenantActivo,
    profesionalId: string,
  ): Promise<{ dia: string; etiqueta: string }[]> {
    const ahora = new Date();
    const hasta = new Date(ahora.getTime() + VENTANA_DIAS * 24 * 60 * 60 * 1000);
    const huecos = await this.repo.disponibilidad(trx, profesionalId, ahora, hasta);
    const vistos = new Map<string, string>();
    for (const h of huecos) {
      const { dia, fecha } = fechaHoraEnZona(h.inicio, tenant.zonaHoraria);
      if (!vistos.has(dia)) vistos.set(dia, fecha);
    }
    return [...vistos.entries()]
      .map(([dia, etiqueta]) => ({ dia, etiqueta }))
      .slice(0, MAX_OPCIONES_DIAS);
  }

  private async huecosDelDia(
    trx: Trx,
    tenant: TenantActivo,
    profesionalId: string,
    dia: string,
  ): Promise<HuecoDisponible[]> {
    const ahora = new Date();
    const hasta = new Date(ahora.getTime() + VENTANA_DIAS * 24 * 60 * 60 * 1000);
    const huecos = await this.repo.disponibilidad(trx, profesionalId, ahora, hasta);
    return huecos
      .filter((h) => fechaHoraEnZona(h.inicio, tenant.zonaHoraria).dia === dia)
      .slice(0, MAX_OPCIONES_HUECOS);
  }

  /** RN-2.3: el intervalo elegido tiene que seguir siendo un hueco exacto libre. */
  private async huecoSigueLibre(
    trx: Trx,
    profesionalId: string,
    inicio: string,
    fin: string,
  ): Promise<boolean> {
    const huecos = await this.repo.disponibilidad(
      trx,
      profesionalId,
      new Date(inicio),
      new Date(fin),
    );
    return huecos.some((h) => h.inicio === inicio && h.fin === fin);
  }

  /** RN-2.13: recordatorios a inicio − 24 h y − 2 h; los ya vencidos no van. */
  private recordatorios(inicio: string): { r24: Date | null; r2: Date | null } {
    const ahora = Date.now();
    const i = new Date(inicio).getTime();
    const r24 = new Date(i - 24 * 60 * 60 * 1000);
    const r2 = new Date(i - 2 * 60 * 60 * 1000);
    return { r24: r24.getTime() > ahora ? r24 : null, r2: r2.getTime() > ahora ? r2 : null };
  }

  private itemTurno(t: TurnoDeTelefono, tenant: TenantActivo): string {
    const { fecha, hora } = fechaHoraEnZona(t.inicio, tenant.zonaHoraria);
    return `${fecha} ${hora} con ${t.profesionalNombre}`;
  }

  private guardar(
    trx: Trx,
    telefono: string,
    paso: string,
    datos: DatosConversacion,
  ): Promise<void> {
    return this.repo.guardarConversacion(trx, {
      telefono,
      paso,
      datos,
      expiraEn: new Date(Date.now() + VIGENCIA_CONVERSACION_MS),
    });
  }

  /**
   * La respuesta se encola como notificación `chatbot` con `programada_para`
   * = ahora: sale por el worker con los reintentos de la cola (RN-2.31).
   */
  private responder(trx: Trx, telefono: string, texto: string): Promise<string> {
    return this.repo.encolar(trx, {
      turnoId: null,
      canal: 'whatsapp',
      plantilla: 'chatbot',
      destino: telefono,
      payload: { texto },
    });
  }
}
