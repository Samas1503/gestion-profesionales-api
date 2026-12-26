import { Injectable } from '@nestjs/common';
import { Sesion } from '../../../common/contexto/contexto-request';
import { ErrorDeDominio } from '../../../common/errors/error-de-dominio';
import { TransactionRunner } from '../../../database/transaction-runner';
import { AuditoriaService } from '../../auditoria/auditoria.service';
import { ClinicaRepository, esCodigoPg } from '../repositories/clinica.repository';
import { CatalogosClinicosService } from './catalogos-clinicos.service';

/** RN-4.9: normalización de documento igual que agenda (compatibilidad etapa 2). */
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

function normalizarTelefono(telefono?: string | null): string | null {
  if (telefono === undefined || telefono === null) return null;
  const t = telefono.replace(/[\s-]/g, '');
  if (!/^\+[1-9][0-9]{7,14}$/.test(t))
    throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'telefono debe tener formato E.164');
  return t;
}

function fechaIso(valor: string, campo: string): string {
  if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(valor))
    throw new ErrorDeDominio('SOLICITUD_INVALIDA', `${campo} debe tener formato AAAA-MM-DD`);
  return valor;
}

@Injectable()
export class HistoriasService {
  constructor(
    private readonly runner: TransactionRunner,
    private readonly repo: ClinicaRepository,
    private readonly auditoria: AuditoriaService,
    private readonly catalogos: CatalogosClinicosService,
  ) {}

  /** Profesional vinculado o 403 PROFESIONAL_NO_VINCULADO (HU-4.7). */
  profesionalDeSesion(sesion: Sesion): string {
    if (!sesion.roles.includes('profesional') || !sesion.profesionalId)
      throw new ErrorDeDominio('PROFESIONAL_NO_VINCULADO');
    return sesion.profesionalId;
  }

  // ---------------------------------------------------------------- pacientes
  /** Búsqueda exacta de la interfaz clínica: filtros obligatorios, máximo un
   * resultado (RN-4.9/PA-4.13). Sin contenido clínico. */
  async buscarPacienteExacto(query: { documentoTipo?: string; documentoNumero?: string }) {
    if (!query.documentoTipo || !query.documentoNumero)
      throw new ErrorDeDominio(
        'SOLICITUD_INVALIDA',
        'documentoTipo y documentoNumero son obligatorios en la búsqueda clínica',
      );
    const { tipo, numero } = normalizarDocumento({
      documentoTipo: query.documentoTipo,
      documentoNumero: query.documentoNumero,
    });
    return this.runner.runEnTenant(async (trx) => {
      const paciente = await this.repo.pacientePorDocumento(trx, tipo, numero);
      // HU-4.1: la búsqueda exacta se audita sin documento, nombre ni teléfono
      // en el detalle; solo el resultado agregado.
      await this.auditoria.registrar(trx, {
        accion: 'paciente.buscar',
        recursoTipo: 'paciente',
        recursoId: paciente?.id ?? null,
        detalle: { encontrado: paciente !== null },
      });
      return paciente ? [paciente] : [];
    });
  }

  async crearPaciente(body: {
    documentoTipo?: string;
    documentoNumero: string;
    nombreCompleto?: string;
    telefono?: string;
    fechaNacimiento?: string;
    ocupacion?: string;
  }) {
    const { tipo, numero } = normalizarDocumento(body);
    const telefono = normalizarTelefono(body.telefono);
    const fechaNacimiento = body.fechaNacimiento
      ? fechaIso(body.fechaNacimiento, 'fechaNacimiento')
      : undefined;
    return this.runner.runEnTenant(async (trx) => {
      const creado = await this.repo.crearPaciente(trx, {
        documentoTipo: tipo,
        documentoNumero: numero,
        nombreCompleto: body.nombreCompleto ?? null,
        telefono,
        fechaNacimiento: fechaNacimiento ?? null,
        ocupacion: body.ocupacion ?? null,
      });
      if (!creado) {
        const existente = await this.repo.pacientePorDocumento(trx, tipo, numero);
        throw new ErrorDeDominio('PACIENTE_EXISTENTE', undefined, {
          pacienteId: existente?.id ?? null,
        });
      }
      await this.auditoria.registrar(trx, {
        accion: 'paciente.crear',
        recursoTipo: 'paciente',
        recursoId: creado.id,
        detalle: { documentoTipo: tipo },
      });
      return creado;
    });
  }

  async actualizarPaciente(
    pacienteId: string,
    body: {
      nombreCompleto?: string | null;
      telefono?: string | null;
      fechaNacimiento?: string | null;
      ocupacion?: string | null;
    },
    sesion: Sesion,
  ) {
    const profesionalId = this.profesionalDeSesion(sesion);
    return this.runner.runEnTenant(async (trx) => {
      const paciente = await this.repo.pacientePorId(trx, pacienteId);
      // 404 uniforme: nunca revela existencia a quien no está vinculado (RN-4.8).
      if (!paciente || !(await this.repo.pacienteVinculado(trx, pacienteId, profesionalId))) {
        throw new ErrorDeDominio('NO_ENCONTRADO');
      }
      const datos: Record<string, unknown> = {};
      if ('nombreCompleto' in body) datos.nombreCompleto = body.nombreCompleto;
      if ('telefono' in body) datos.telefono = normalizarTelefono(body.telefono);
      if ('fechaNacimiento' in body)
        datos.fechaNacimiento = body.fechaNacimiento
          ? fechaIso(body.fechaNacimiento, 'fechaNacimiento')
          : null;
      if ('ocupacion' in body) datos.ocupacion = body.ocupacion;
      await this.repo.actualizarPaciente(trx, pacienteId, datos);
      await this.auditoria.registrar(trx, {
        accion: 'paciente.actualizar',
        recursoTipo: 'paciente',
        recursoId: pacienteId,
      });
      return this.repo.pacientePorId(trx, pacienteId);
    });
  }

  // ---------------------------------------------------------------- historias
  async crearHistoria(body: { pacienteId: string }, sesion: Sesion) {
    const profesionalId = this.profesionalDeSesion(sesion);
    return this.runner.runEnTenant(async (trx) => {
      const existente = await this.repo.historiaPorPacienteProfesional(
        trx,
        body.pacienteId,
        profesionalId,
      );
      if (existente) {
        throw new ErrorDeDominio('HISTORIA_EXISTENTE', undefined, {
          historiaId: existente.id,
        });
      }
      // La existencia del paciente la valida la FK: cualquier profesional puede
      // abrir su propia historia de un paciente del tenant aunque todavía no
      // esté vinculado a él (la búsqueda exacta es cross-professional). La
      // lectura directa del paciente por RLS solo aplica tras crear el vínculo.
      let historia;
      try {
        historia = await this.repo.crearHistoria(trx, body.pacienteId, profesionalId);
      } catch (error) {
        if (esCodigoPg(error, '23503')) throw new ErrorDeDominio('NO_ENCONTRADO');
        throw error;
      }
      if (!historia) {
        // La prevalidación no vio la historia pero la unicidad sí: carrera
        // contra otra alta del mismo profesional; se relee para el 409.
        const ganadora = await this.repo.historiaPorPacienteProfesional(
          trx,
          body.pacienteId,
          profesionalId,
        );
        throw new ErrorDeDominio('HISTORIA_EXISTENTE', undefined, {
          historiaId: ganadora?.id ?? null,
        });
      }
      // Recién ahora el paciente es visible para el profesional: el vínculo de
      // la historia creada en esta misma transacción habilita la política.
      const paciente = await this.repo.pacientePorId(trx, body.pacienteId);
      await this.auditoria.registrar(trx, {
        accion: 'historia.crear',
        recursoTipo: 'historia_clinica',
        recursoId: historia.id,
      });
      return { ...historia, paciente };
    });
  }

  /**
   * Lectura completa de la historia (RN-4.2/RN-4.17): solo el profesional
   * tratante la ve; cualquier otro profesional recibe el mismo 404 que una
   * historia inexistente. Audita historia.consultar sin contenido clínico.
   */
  async obtenerHistoria(historiaId: string, sesion: Sesion) {
    const profesionalId = this.profesionalDeSesion(sesion);
    return this.runner.runEnTenant(async (trx) => {
      const historia = await this.repo.historiaPorId(trx, historiaId);
      if (!historia || historia.profesionalId !== profesionalId) {
        throw new ErrorDeDominio('NO_ENCONTRADO');
      }
      const [entradas, encuentros, paciente] = await Promise.all([
        this.repo.entradasDeHistoria(trx, historiaId),
        this.repo.encuentrosDeHistoria(trx, historiaId),
        this.repo.pacientePorId(trx, historia.pacienteId),
      ]);
      await this.auditoria.registrar(trx, {
        accion: 'historia.consultar',
        recursoTipo: 'historia_clinica',
        recursoId: historiaId,
      });
      return {
        ...historia,
        paciente: paciente
          ? {
              id: paciente.id,
              nombreCompleto: paciente.nombreCompleto,
              documentoTipo: paciente.documentoTipo,
              documentoNumero: paciente.documentoNumero,
              fechaNacimiento: paciente.fechaNacimiento,
              ocupacion: paciente.ocupacion,
            }
          : null,
        entradas,
        encuentros: encuentros.map((e) => ({
          id: e.id,
          tipo: e.tipo,
          estado: e.estado,
          motivo: e.motivo,
          turnoId: e.turnoId,
          cerradoEn: e.cerradoEn,
          creadoEn: e.creadoEn,
        })),
      };
    });
  }

  /** HU-4.4: listado de historias propias del profesional (paginación por cursor). */
  async listarHistoriasPropias(sesion: Sesion, paginacion: { limite: number; cursor?: string }) {
    const profesionalId = this.profesionalDeSesion(sesion);
    return this.runner.runEnTenant(async (trx) => {
      const params: unknown[] = [profesionalId, paginacion.limite + 1];
      let cursorCond = '';
      if (paginacion.cursor) {
        params.push(paginacion.cursor);
        cursorCond = ' and id > $3::uuid';
      }
      const filas = await trx.query<{
        id: string;
        pacienteId: string;
        profesionalId: string;
        numeroHistoria: number;
        creadoEn: string;
        nombreCompleto: string | null;
      }>(
        `select h.id, h.paciente_id as "pacienteId", h.profesional_id as "profesionalId",
                h.numero_historia as "numeroHistoria", h.creado_en as "creadoEn",
                p.nombre_completo as "nombreCompleto"
         from historias_clinicas h
         join pacientes p on p.tenant_id = h.tenant_id and p.id = h.paciente_id
         where h.profesional_id = $1 ${cursorCond}
         order by h.id
         limit $2`,
        params,
      );
      const datos = filas.slice(0, paginacion.limite);
      return {
        datos,
        siguienteCursor: filas.length > paginacion.limite ? (datos.at(-1)?.id ?? null) : null,
      };
    });
  }

  // ----------------------------------------------------------------- entradas
  async crearEntrada(
    historiaId: string,
    body: {
      nota: string;
      encuentroId?: string;
      corrigeEntradaId?: string;
      datos?: Record<string, unknown>;
      fichas?: { zona: string; detalle?: string }[];
    },
    sesion: Sesion,
  ) {
    const profesionalId = this.profesionalDeSesion(sesion);
    if (!body.nota || body.nota.trim().length === 0 || body.nota.length > 10000)
      throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'nota es obligatoria (1 a 10000)');
    return this.runner.runEnTenant(async (trx) => {
      const historia = await this.repo.historiaPorId(trx, historiaId);
      if (!historia || historia.profesionalId !== profesionalId) {
        throw new ErrorDeDominio('NO_ENCONTRADO');
      }
      if (body.encuentroId) {
        const encuentro = await this.repo.encuentroPorId(trx, body.encuentroId);
        if (!encuentro || encuentro.historiaId !== historiaId)
          throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'encuentroId no pertenece a la historia');
      }
      let corrigeEntradaId: string | null = null;
      if (body.corrigeEntradaId) {
        // RN-4.6: la corrección referencia una entrada existente de la misma
        // historia; la original no se modifica jamás.
        const original = await this.repo.entradaPorId(trx, body.corrigeEntradaId);
        if (!original || original.historiaId !== historiaId)
          throw new ErrorDeDominio(
            'SOLICITUD_INVALIDA',
            'corrigeEntradaId no pertenece a la historia',
          );
        corrigeEntradaId = original.id;
      }
      const fichas = body.fichas ?? [];
      if (fichas.length > 30)
        throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'máximo 30 fichas por entrada');
      for (const ficha of fichas) {
        const zona = await this.catalogos.zonaPorCodigo(trx, ficha.zona);
        if (!zona) throw new ErrorDeDominio('ZONA_NO_CATALOGADA');
        if (ficha.detalle && ficha.detalle.length > 1000)
          throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'detalle de ficha demasiado largo');
      }
      // Entrada y fichas en la misma transacción (RN-4.5).
      const entrada = await this.repo.crearEntrada(trx, {
        historiaId,
        encuentroId: body.encuentroId ?? null,
        profesionalId,
        nota: body.nota,
        corrigeEntradaId,
        datos: body.datos ?? null,
      });
      const fichasCreadas = [];
      for (const ficha of fichas) {
        const creada = await this.repo.crearFicha(
          trx,
          historiaId,
          entrada.id,
          ficha.zona,
          ficha.detalle ?? null,
        );
        fichasCreadas.push({ id: creada.id, zona: ficha.zona, detalle: ficha.detalle ?? null });
      }
      await this.auditoria.registrar(trx, {
        accion: 'historia.registrar_entrada',
        recursoTipo: 'historia_clinica',
        recursoId: historiaId,
      });
      return { id: entrada.id, creadoEn: entrada.creadoEn, fichas: fichasCreadas };
    });
  }
}
