import { Injectable } from '@nestjs/common';
import { ErrorDeDominio } from '../../../common/errors/error-de-dominio';
import { TransactionRunner } from '../../../database/transaction-runner';
import { Sesion } from '../../../common/contexto/contexto-request';
import { AuditoriaService } from '../../auditoria/auditoria.service';
import { ClinicaRepository } from '../repositories/clinica.repository';
import { CatalogosClinicosService } from './catalogos-clinicos.service';
import { EsquemaPlantillaService } from './esquema-plantilla.service';
import { MaterializacionService } from './materializacion.service';
import { HistoriasService } from './historias.service';

const TIPOS_ENCUENTRO = ['evaluacion_inicial', 'control', 'urgencia'] as const;

/**
 * Ciclo de vida del encuentro clínico (HU-4.9 a HU-4.12, RN-4.10 a RN-4.15,
 * RN-4.21, RN-4B.21 a 4B.30).
 */
@Injectable()
export class EncuentrosService {
  constructor(
    private readonly runner: TransactionRunner,
    private readonly repo: ClinicaRepository,
    private readonly auditoria: AuditoriaService,
    private readonly catalogos: CatalogosClinicosService,
    private readonly esquemas: EsquemaPlantillaService,
    private readonly materializacion: MaterializacionService,
    private readonly historias: HistoriasService,
  ) {}

  /** Carga la definición + catálogos resueltos + esquema efectivo de una versión. */
  private async contextoVersion(
    trx: Parameters<Parameters<TransactionRunner['runEnTenant']>[0]>[0],
    versionId: string,
  ) {
    const definicion = await this.repo.definicionVersion(trx, versionId);
    if (!definicion) throw new ErrorDeDominio('NO_ENCONTRADO');
    const version = await this.repo.versionPorId(trx, versionId);
    const plantilla = definicion.plantillaId
      ? await this.repo.plantillaPorId(trx, definicion.plantillaId)
      : null;
    const catalogos = await this.repo.resolverCatalogosDeVersion(trx, definicion);
    const obligatoriedad = plantilla
      ? await this.repo.obligatoriedadTenant(trx, plantilla.id)
      : new Map<string, boolean>();
    const requeridosTenant = new Set(
      [...obligatoriedad.entries()].filter(([, v]) => v).map(([k]) => k),
    );
    const esquema =
      definicion.estado === 'publicada' && definicion.jsonSchema
        ? definicion.jsonSchema
        : this.esquemas.generarEsquema(definicion, catalogos, requeridosTenant);
    return { definicion, version, plantilla, catalogos, obligatoriedad, requeridosTenant, esquema };
  }

  // ------------------------------------------------------------- creación
  async crearEncuentro(
    historiaId: string,
    body: {
      plantillaVersionId: string;
      tipo: string;
      motivo: string;
      tiempoEvolucion?: string;
      turnoId?: string;
    },
    sesion: Sesion,
  ) {
    const profesionalId = this.historias.profesionalDeSesion(sesion);
    if (!TIPOS_ENCUENTRO.includes(body.tipo as (typeof TIPOS_ENCUENTRO)[number]))
      throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'tipo inválido');
    if (!body.motivo || body.motivo.trim().length === 0 || body.motivo.length > 2000)
      throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'motivo es obligatorio (1 a 2000)');
    return this.runner.runEnTenant(async (trx) => {
      const historia = await this.repo.historiaPorId(trx, historiaId);
      if (!historia || historia.profesionalId !== profesionalId) {
        throw new ErrorDeDominio('NO_ENCONTRADO');
      }
      // HU-4.9: solo versiones publicadas; borrador/retirada → 422 uniforme.
      const version = await this.repo.versionPorId(trx, body.plantillaVersionId);
      if (!version || version.estado !== 'publicada') {
        throw new ErrorDeDominio('PLANTILLA_NO_VIGENTE');
      }
      if (body.turnoId) {
        const turno = await this.repo.turnoPorId(trx, body.turnoId);
        if (!turno || turno.profesionalId !== profesionalId)
          throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'turnoId no pertenece al profesional');
        if (turno.pacienteId !== historia.pacienteId)
          throw new ErrorDeDominio(
            'TURNO_NO_ATENDIBLE',
            'el turno no corresponde al paciente de la historia',
          );
      }
      const encuentro = await this.repo.crearEncuentro(trx, {
        historiaId,
        profesionalId,
        turnoId: body.turnoId ?? null,
        tipo: body.tipo,
        motivo: body.motivo,
        tiempoEvolucion: body.tiempoEvolucion ?? null,
        plantillaVersionId: body.plantillaVersionId,
      });
      await this.repo.guardarRespuestas(
        trx,
        encuentro.id,
        body.plantillaVersionId,
        {},
        sesion.userId,
      );
      await this.auditoria.registrar(trx, {
        accion: 'encuentro.crear',
        recursoTipo: 'encuentro',
        recursoId: encuentro.id,
      });
      return encuentro;
    });
  }

  // ------------------------------------------------------------------ lectura
  async obtenerEncuentro(encuentroId: string, sesion: Sesion) {
    const profesionalId = this.historias.profesionalDeSesion(sesion);
    return this.runner.runEnTenant(async (trx) => {
      const encuentro = await this.repo.encuentroPorId(trx, encuentroId);
      if (!encuentro || encuentro.profesionalId !== profesionalId) {
        throw new ErrorDeDominio('NO_ENCONTRADO');
      }
      const [respuestas, nucleo, firmas] = await Promise.all([
        this.repo.respuestasDeEncuentro(trx, encuentroId),
        encuentro.estado === 'cerrado'
          ? this.repo.nucleoDeEncuentro(trx, encuentroId)
          : Promise.resolve(null),
        this.repo.firmasDeEncuentro(trx, encuentroId),
      ]);
      await this.auditoria.registrar(trx, {
        accion: 'encuentro.consultar',
        recursoTipo: 'encuentro',
        recursoId: encuentroId,
      });
      return { ...encuentro, respuestas, nucleo, firmas };
    });
  }

  // --------------------------------------------------------- guardado borrador
  async guardarRespuestas(
    encuentroId: string,
    body: { respuestas: Record<string, unknown> },
    sesion: Sesion,
  ) {
    const profesionalId = this.historias.profesionalDeSesion(sesion);
    if (!body.respuestas || typeof body.respuestas !== 'object' || Array.isArray(body.respuestas))
      throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'respuestas debe ser un objeto');
    return this.runner.runEnTenant(async (trx) => {
      const encuentro = await this.repo.encuentroPorId(trx, encuentroId);
      if (!encuentro || encuentro.profesionalId !== profesionalId) {
        throw new ErrorDeDominio('NO_ENCONTRADO');
      }
      if (encuentro.estado === 'cerrado') throw new ErrorDeDominio('ENCUENTRO_CERRADO');
      const ctx = await this.contextoVersion(trx, encuentro.plantillaVersionId);
      const documento = body.respuestas;
      const camposConocidos = this.esquemas.camposDe(ctx.definicion);

      // Firmas embebidas: el valor puede ser {firmaId} ya registrada o la carga
      // nueva {firmante, trazo|imagenRef}; la segunda materializa la fila en la
      // misma transacción y se reemplaza por la referencia (RN-4B.22).
      for (const [codigo, campo] of camposConocidos) {
        if (campo.tipo !== 'firma') continue;
        const valor = documento[codigo] as Record<string, unknown> | undefined;
        if (!valor || typeof valor !== 'object') continue;
        if (typeof valor.firmaId === 'string') continue;
        const firmante = (campo.validaciones?.firmante as string | undefined) ?? 'profesional';
        const trazo = valor.trazo ?? null;
        const imagenRef = typeof valor.imagenRef === 'string' ? valor.imagenRef : null;
        if (!trazo && !imagenRef) continue;
        const firma = await this.repo.crearFirma(trx, {
          encuentroId,
          consentimientoId: null,
          firmante: typeof valor.firmante === 'string' ? valor.firmante : firmante,
          trazo,
          imagenRef,
        });
        documento[codigo] = { firmaId: firma.id };
      }

      // Validación parcial: solo los campos presentes y sus tipos (RN-4B.21).
      const errores = this.esquemas.validar(ctx.esquema, documento, 'parcial');
      if (errores.length > 0) {
        throw new ErrorDeDominio(
          'RESPUESTAS_INVALIDAS',
          'el documento no respeta los tipos de la plantilla',
          { errores },
        );
      }
      await this.validacionSemantica(trx, documento, camposConocidos);
      await this.repo.guardarRespuestas(
        trx,
        encuentroId,
        encuentro.plantillaVersionId,
        documento,
        sesion.userId,
      );
      await this.auditoria.registrar(trx, {
        accion: 'encuentro.guardar_respuestas',
        recursoTipo: 'encuentro',
        recursoId: encuentroId,
      });
      return { encuentroId, guardado: true };
    });
  }

  /** Validación semántica posterior al esquema: existencia/asignabilidad CIE-10,
   * zonas y pareja zona/lateralidad en los campos cie10 (RN-4B.27). */
  private async validacionSemantica(
    trx: Parameters<Parameters<TransactionRunner['runEnTenant']>[0]>[0],
    documento: Record<string, unknown>,
    campos: Map<string, { tipo: string }>,
  ) {
    for (const [codigo, campo] of campos) {
      const valor = documento[codigo];
      if (valor === undefined || valor === null) continue;
      if (campo.tipo === 'cie10') {
        const items = Array.isArray(valor) ? valor : [valor];
        for (const item of items as {
          codigo: string;
          versionCatalogo: string;
          zona?: string;
          lateralidad?: string;
        }[]) {
          await this.catalogos.validarValorCie10(trx, item);
        }
      }
    }
  }

  // ------------------------------------------------------------------- cierre
  /**
   * RN-4.13/RN-4.21: cascada determinística —
   * 1) esquema/requeridos → RESPUESTAS_INCOMPLETAS (punteros JSON)
   * 2) firma profesional → FIRMA_FALTANTE
   * 3) invariante CIE-10 → DIAGNOSTICO_CIE10_FALTANTE
   * Cierre + materialización del núcleo en una sola transacción; cualquier
   * fallo revierte todo y el encuentro queda en borrador.
   */
  async cerrarEncuentro(encuentroId: string, sesion: Sesion) {
    const profesionalId = this.historias.profesionalDeSesion(sesion);
    return this.runner.runEnTenant(async (trx) => {
      const encuentro = await this.repo.encuentroPorId(trx, encuentroId);
      if (!encuentro || encuentro.profesionalId !== profesionalId) {
        throw new ErrorDeDominio('NO_ENCONTRADO');
      }
      if (encuentro.estado === 'cerrado') throw new ErrorDeDominio('ENCUENTRO_CERRADO');
      const ctx = await this.contextoVersion(trx, encuentro.plantillaVersionId);
      const documento = await this.repo.respuestasDeEncuentro(trx, encuentroId);
      const camposConocidos = this.esquemas.camposDe(ctx.definicion);

      // Paso 1: esquema completo (requeridos efectivos: base OR tenant, menos
      // invisibles por condición no cumplida) + tipos. Los campos de tipo firma
      // no participan de esta cascada: su ausencia se valida en el paso 2 como
      // FIRMA_FALTANTE, que es el error de dominio específico (RN-4.15).
      const esCampoFirma = (puntero: string) =>
        camposConocidos.get(puntero.replace(/^\//, ''))?.tipo === 'firma';
      const errores = this.esquemas
        .validar(ctx.esquema, documento, 'completo')
        .filter((e) => !(e.mensaje === 'falta campo obligatorio' && esCampoFirma(e.puntero)));
      const faltantes = this.esquemas
        .obligatoriosEfectivos(ctx.definicion, ctx.requeridosTenant, documento)
        .filter((codigo) => camposConocidos.get(codigo)?.tipo !== 'firma')
        .filter((codigo) => !errores.some((e) => e.puntero === `/${codigo}`));
      const todos = [
        ...errores,
        ...faltantes.map((codigo) => ({
          puntero: `/${codigo}`,
          mensaje: 'falta campo obligatorio',
        })),
      ];
      if (todos.length > 0) {
        throw new ErrorDeDominio('RESPUESTAS_INCOMPLETAS', undefined, { errores: todos });
      }
      await this.validacionSemantica(trx, documento, camposConocidos);

      // Paso 2: firma del profesional (RN-4.15).
      const firmas = await this.repo.firmasDeEncuentro(trx, encuentroId);
      if (!firmas.some((f) => f.firmante === 'profesional')) {
        throw new ErrorDeDominio('FIRMA_FALTANTE');
      }

      // Paso 3: materialización del núcleo (whitelist) y verificación del
      // invariante CIE-10 sobre las filas efectivamente materializadas.
      const resultado = await this.materializacion.materializar(trx, {
        encuentroId,
        historiaId: encuentro.historiaId,
        definicion: ctx.definicion,
        documento,
      });
      if (resultado.diagnosticos === 0) {
        throw new ErrorDeDominio('DIAGNOSTICO_CIE10_FALTANTE');
      }

      await this.repo.cerrarEncuentro(trx, encuentroId);
      await this.auditoria.registrar(trx, {
        accion: 'encuentro.cerrar',
        recursoTipo: 'encuentro',
        recursoId: encuentroId,
      });
      return { id: encuentroId, estado: 'cerrado' as const };
    });
  }

  // --------------------------------------------------------------- evolución
  async crearEvolucion(
    encuentroId: string,
    body: { nota: string; fichas?: { zona: string; detalle?: string }[] },
    sesion: Sesion,
  ) {
    const profesionalId = this.historias.profesionalDeSesion(sesion);
    if (!body.nota || body.nota.trim().length === 0 || body.nota.length > 10000)
      throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'nota es obligatoria (1 a 10000)');
    return this.runner.runEnTenant(async (trx) => {
      const encuentro = await this.repo.encuentroPorId(trx, encuentroId);
      if (!encuentro || encuentro.profesionalId !== profesionalId) {
        throw new ErrorDeDominio('NO_ENCONTRADO');
      }
      // HU-4.12: la evolución exige encuentro cerrado (la atención quedó registrada).
      if (encuentro.estado !== 'cerrado') {
        throw new ErrorDeDominio('ENCUENTRO_BORRADOR');
      }
      const fichas = body.fichas ?? [];
      for (const ficha of fichas) {
        const zona = await this.catalogos.zonaPorCodigo(trx, ficha.zona);
        if (!zona) throw new ErrorDeDominio('ZONA_NO_CATALOGADA');
      }
      const entrada = await this.repo.crearEntrada(trx, {
        historiaId: encuentro.historiaId,
        encuentroId,
        profesionalId,
        nota: body.nota,
        corrigeEntradaId: null,
        datos: null,
      });
      const fichasCreadas = [];
      for (const ficha of fichas) {
        const creada = await this.repo.crearFicha(
          trx,
          encuentro.historiaId,
          entrada.id,
          ficha.zona,
          ficha.detalle ?? null,
        );
        fichasCreadas.push({ id: creada.id, zona: ficha.zona, detalle: ficha.detalle ?? null });
      }
      await this.auditoria.registrar(trx, {
        accion: 'encuentro.registrar_evolucion',
        recursoTipo: 'encuentro',
        recursoId: encuentroId,
      });
      return { id: entrada.id, creadoEn: entrada.creadoEn, fichas: fichasCreadas };
    });
  }
}
