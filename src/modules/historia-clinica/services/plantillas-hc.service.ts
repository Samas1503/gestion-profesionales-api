import { Injectable } from '@nestjs/common';
import { ErrorDeDominio } from '../../../common/errors/error-de-dominio';
import { TransactionRunner } from '../../../database/transaction-runner';
import { AuditoriaService } from '../../auditoria/auditoria.service';
import { ClinicaRepository } from '../repositories/clinica.repository';
import { EsquemaPlantillaService } from './esquema-plantilla.service';

const TIPOS_CAMPO = [
  'texto_corto',
  'texto_largo',
  'numero',
  'fecha',
  'fecha_hora',
  'booleano',
  'opcion_unica',
  'opcion_multiple',
  'escala',
  'bilateral',
  'zona_corporal',
  'tabla_repetible',
  'cie10',
  'firma',
  'adjunto',
];
const NUCLEOS_DESTINO = [
  'hc_antecedentes',
  'hc_alergias',
  'hc_medicaciones',
  'hc_diagnosticos',
  'hc_procedimientos',
  'hc_derivaciones',
];

/** Administración de plantillas configurables (anexo B): versionado inmutable
 * borrador → publicada → retirada, publicación transaccional que retira la
 * predecesora y congela el JSON Schema, y overlay de obligatoriedad del tenant. */
@Injectable()
export class PlantillasHcService {
  constructor(
    private readonly runner: TransactionRunner,
    private readonly repo: ClinicaRepository,
    private readonly auditoria: AuditoriaService,
    private readonly esquemas: EsquemaPlantillaService,
  ) {}

  async listar() {
    return this.runner.runEnTenant(async (trx) => {
      const plantillas = await this.repo.plantillasTodas(trx);
      const resultado = [];
      for (const p of plantillas) {
        const versiones = await this.repo.versionesDePlantilla(trx, p.id);
        resultado.push({ ...p, versiones });
      }
      return resultado;
    });
  }

  async crear(body: { codigo: string; nombre: string; especialidad: string }) {
    if (!/^[a-z][a-z0-9-]{1,60}$/.test(body.codigo ?? ''))
      throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'codigo debe ser slug en minúsculas');
    if (!body.nombre?.trim()) throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'nombre obligatorio');
    return this.runner.runEnTenant(async (trx) => {
      const existente = await this.repo.plantillaPorCodigo(trx, body.codigo);
      if (existente)
        throw new ErrorDeDominio('CONFLICTO', 'ya existe una plantilla con ese código');
      const plantilla = await this.repo.crearPlantilla(trx, body);
      const version = await this.repo.crearVersion(trx, plantilla.id);
      await this.auditoria.registrar(trx, {
        accion: 'plantilla.crear',
        recursoTipo: 'plantilla_hc',
        recursoId: plantilla.id,
      });
      return { id: plantilla.id, versionBorrador: version };
    });
  }

  async clonarEnBorrador(plantillaId: string, body: { copiarDeVersionId?: string }) {
    return this.runner.runEnTenant(async (trx) => {
      const plantilla = await this.repo.plantillaPorId(trx, plantillaId);
      if (!plantilla) throw new ErrorDeDominio('NO_ENCONTRADO');
      const versiones = await this.repo.versionesDePlantilla(trx, plantillaId);
      if (versiones.some((v) => v.estado === 'borrador'))
        throw new ErrorDeDominio('CONFLICTO', 'ya existe una versión en borrador');
      const origenId =
        body.copiarDeVersionId ?? versiones.filter((v) => v.estado !== 'borrador').at(-1)?.id;
      const nueva = await this.repo.crearVersion(trx, plantillaId);
      if (origenId) await this.repo.copiarDefinicion(trx, origenId, nueva.id);
      await this.auditoria.registrar(trx, {
        accion: 'plantilla.crear_version',
        recursoTipo: 'plantilla_hc',
        recursoId: plantillaId,
      });
      return { id: nueva.id, numero: nueva.numero };
    });
  }

  /** Definición completa de la versión (secciones/campos/layout + jsonSchema). */
  async definicion(versionId: string) {
    return this.runner.runEnTenant(async (trx) => {
      const definicion = await this.repo.definicionVersion(trx, versionId);
      if (!definicion) throw new ErrorDeDominio('NO_ENCONTRADO');
      return definicion;
    });
  }

  /** RN-4B.27: resolución de la vigente por especialidad del tenant. Exige el
   * parámetro y devuelve la versión publicada no retirada solo cuando hay
   * exactamente una candidata; con cero o varias, 422 PLANTILLA_NO_VIGENTE. */
  async vigentePorEspecialidad(especialidad?: string) {
    if (!especialidad?.trim()) {
      throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'especialidad es obligatoria');
    }
    const normalizada = especialidad.trim().toLowerCase();
    return this.runner.runEnTenant(async (trx) => {
      const plantillas = await this.repo.plantillasTodas(trx);
      const candidatas: { plantilla: (typeof plantillas)[number]; versionId: string }[] = [];
      for (const plantilla of plantillas) {
        if ((plantilla.especialidad ?? '').trim().toLowerCase() !== normalizada) continue;
        const vigente = await this.repo.versionVigente(trx, plantilla.id);
        if (vigente) candidatas.push({ plantilla, versionId: vigente.id });
      }
      if (candidatas.length !== 1) throw new ErrorDeDominio('PLANTILLA_NO_VIGENTE');
      return this.vigente(candidatas[0].plantilla.id);
    });
  }

  /** Versión vigente con su definición y esquema efectivo (RN-4B.21). */
  async vigente(plantillaId: string) {
    return this.runner.runEnTenant(async (trx) => {
      const plantilla = await this.repo.plantillaPorId(trx, plantillaId);
      if (!plantilla) throw new ErrorDeDominio('NO_ENCONTRADO');
      const vigente = await this.repo.versionVigente(trx, plantillaId);
      if (!vigente) throw new ErrorDeDominio('PLANTILLA_NO_VIGENTE');
      const definicion = await this.repo.definicionVersion(trx, vigente.id);
      const catalogos = await this.repo.resolverCatalogosDeVersion(trx, definicion!);
      const obligatoriedad = await this.repo.obligatoriedadTenant(trx, plantilla.id);
      const requeridosTenant = new Set(
        [...obligatoriedad.entries()].filter(([, v]) => v).map(([k]) => k),
      );
      return {
        plantilla,
        version: vigente,
        definicion,
        esquemaEfectivo:
          definicion!.jsonSchema ??
          this.esquemas.generarEsquema(definicion!, catalogos, requeridosTenant),
        catalogos: Object.fromEntries(catalogos),
      };
    });
  }

  private validarCampo(body: Record<string, unknown>) {
    if (!/^[a-z][a-z0-9_]{0,60}$/.test((body.codigo as string) ?? ''))
      throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'codigo de campo debe ser snake_case');
    if (!TIPOS_CAMPO.includes(body.tipo as string))
      throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'tipo de campo inválido');
    if (!body.etiqueta || (body.etiqueta as string).trim().length === 0)
      throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'etiqueta obligatoria');
    if (body.nucleoDestino != null && !NUCLEOS_DESTINO.includes(body.nucleoDestino as string))
      throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'nucleoDestino fuera de la whitelist');
  }

  private async versionBorrador(
    trx: Parameters<Parameters<TransactionRunner['runEnTenant']>[0]>[0],
    versionId: string,
  ) {
    const version = await this.repo.versionPorId(trx, versionId);
    if (!version) throw new ErrorDeDominio('NO_ENCONTRADO');
    // Spec anexo B §10: editar una versión publicada o retirada es conflicto
    // de estado, no de contenido.
    if (version.estado !== 'borrador') throw new ErrorDeDominio('VERSION_PUBLICADA_INMUTABLE');
    return version;
  }

  /** PUT completo de la definición del borrador (spec anexo B): reemplaza
   * secciones, campos y layouts en una sola transacción. La validación de
   * campos reutiliza la misma regla del upsert granular. */
  async reemplazarDefinicion(
    versionId: string,
    body: {
      secciones?: Array<Record<string, unknown> & { campos?: Record<string, unknown>[] }>;
      layouts?: Array<{ nombre: string; definicion: unknown }>;
    },
  ) {
    if (!Array.isArray(body.secciones)) {
      throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'secciones es obligatorio');
    }
    for (const seccion of body.secciones) {
      if (!/^[a-z][a-z0-9_]{0,60}$/.test((seccion.codigo as string) ?? ''))
        throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'codigo de sección debe ser snake_case');
      for (const campo of seccion.campos ?? []) this.validarCampo(campo);
    }
    return this.runner.runEnTenant(async (trx) => {
      await this.versionBorrador(trx, versionId);
      await this.repo.borrarDefinicionVersion(trx, versionId);
      let ordenSeccion = 0;
      for (const seccion of body.secciones!) {
        ordenSeccion += 1;
        const creada = await this.repo.upsertSeccion(trx, {
          versionId,
          seccionId: null,
          codigo: seccion.codigo as string,
          titulo: (seccion.titulo as string) ?? (seccion.codigo as string),
          orden: (seccion.orden as number) ?? ordenSeccion,
          bloqueNucleo: (seccion.bloqueNucleo as string) ?? null,
        });
        let ordenCampo = 0;
        for (const campo of seccion.campos ?? []) {
          ordenCampo += 1;
          await this.repo.upsertCampo(trx, {
            seccionId: creada.id,
            campoId: null,
            codigo: campo.codigo as string,
            etiqueta: campo.etiqueta as string,
            tipo: campo.tipo as string,
            orden: (campo.orden as number) ?? ordenCampo,
            obligatorio: campo.obligatorio === true,
            opciones: campo.opciones ?? null,
            validaciones: campo.validaciones ?? null,
            lateralidad: campo.lateralidad === true,
            nucleoDestino: (campo.nucleoDestino as string) ?? null,
            condicionVisible: campo.condicionVisible ?? null,
          });
        }
      }
      for (const layout of body.layouts ?? []) {
        await this.repo.upsertLayout(trx, {
          versionId,
          nombre: layout.nombre,
          definicion: layout.definicion,
        });
      }
      await this.auditoria.registrar(trx, {
        accion: 'plantilla.editar_definicion',
        recursoTipo: 'plantilla_hc_version',
        recursoId: versionId,
      });
      return { reemplazada: true };
    });
  }

  async upsertSeccion(versionId: string, body: Record<string, unknown> & { seccionId?: string }) {
    if (!/^[a-z][a-z0-9_]{0,60}$/.test((body.codigo as string) ?? ''))
      throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'codigo de sección debe ser snake_case');
    return this.runner.runEnTenant(async (trx) => {
      await this.versionBorrador(trx, versionId);
      const seccion = await this.repo.upsertSeccion(trx, {
        versionId,
        seccionId: body.seccionId ?? null,
        codigo: body.codigo as string,
        titulo: (body.titulo as string) ?? (body.codigo as string),
        orden: (body.orden as number) ?? 0,
        bloqueNucleo: (body.bloqueNucleo as string) ?? null,
      });
      await this.auditoria.registrar(trx, {
        accion: 'plantilla.editar_definicion',
        recursoTipo: 'plantilla_hc_version',
        recursoId: versionId,
      });
      return seccion;
    });
  }

  async upsertCampo(
    versionId: string,
    seccionId: string,
    body: Record<string, unknown> & { campoId?: string },
  ) {
    this.validarCampo(body);
    return this.runner.runEnTenant(async (trx) => {
      await this.versionBorrador(trx, versionId);
      const seccion = await this.repo.seccionPorId(trx, versionId, seccionId);
      if (!seccion) throw new ErrorDeDominio('NO_ENCONTRADO');
      const campo = await this.repo.upsertCampo(trx, {
        seccionId,
        campoId: body.campoId ?? null,
        codigo: body.codigo as string,
        etiqueta: body.etiqueta as string,
        tipo: body.tipo as string,
        orden: (body.orden as number) ?? 0,
        obligatorio: body.obligatorio === true,
        opciones: body.opciones ?? null,
        validaciones: body.validaciones ?? null,
        lateralidad: body.lateralidad === true,
        nucleoDestino: (body.nucleoDestino as string) ?? null,
        condicionVisible: body.condicionVisible ?? null,
      });
      await this.auditoria.registrar(trx, {
        accion: 'plantilla.editar_definicion',
        recursoTipo: 'plantilla_hc_version',
        recursoId: versionId,
      });
      return campo;
    });
  }

  async eliminarSeccion(versionId: string, seccionId: string) {
    return this.runner.runEnTenant(async (trx) => {
      await this.versionBorrador(trx, versionId);
      await this.repo.eliminarSeccion(trx, seccionId);
      return { eliminada: true };
    });
  }

  async eliminarCampo(versionId: string, seccionId: string, campoId: string) {
    return this.runner.runEnTenant(async (trx) => {
      await this.versionBorrador(trx, versionId);
      await this.repo.eliminarCampo(trx, campoId);
      return { eliminado: true };
    });
  }

  async eliminarBorrador(versionId: string) {
    return this.runner.runEnTenant(async (trx) => {
      await this.versionBorrador(trx, versionId);
      await this.repo.eliminarVersionBorrador(trx, versionId);
      return { eliminada: true };
    });
  }

  /**
   * Publicación transaccional (RN-4B.3/4B.30): exige al menos un campo cie10
   * proyectando a hc_diagnosticos, genera y congela el JSON Schema, retira la
   * predecesora publicada y publica la nueva en la misma transacción.
   */
  async publicar(versionId: string) {
    return this.runner.runEnTenant(async (trx) => {
      await this.versionBorrador(trx, versionId);
      const definicion = await this.repo.definicionVersion(trx, versionId);
      const tieneCie10 = definicion!.secciones.some((s) =>
        s.campos.some((c) => c.tipo === 'cie10' && c.nucleoDestino === 'hc_diagnosticos'),
      );
      if (!tieneCie10) throw new ErrorDeDominio('PLANTILLA_SIN_CIE10');
      const catalogos = await this.repo.resolverCatalogosDeVersion(trx, definicion!);
      const esquema = this.esquemas.generarEsquema(definicion!, catalogos);
      await this.repo.publicarVersion(trx, versionId, esquema);
      await this.auditoria.registrar(trx, {
        accion: 'plantilla.publicar',
        recursoTipo: 'plantilla_hc_version',
        recursoId: versionId,
      });
      return { id: versionId, estado: 'publicada' as const };
    });
  }

  async retirar(versionId: string) {
    return this.runner.runEnTenant(async (trx) => {
      const version = await this.repo.versionPorId(trx, versionId);
      if (!version) throw new ErrorDeDominio('NO_ENCONTRADO');
      if (version.estado !== 'publicada') throw new ErrorDeDominio('ESTADO_INVALIDO');
      await this.repo.retirarVersion(trx, versionId);
      await this.auditoria.registrar(trx, {
        accion: 'plantilla.retirar',
        recursoTipo: 'plantilla_hc_version',
        recursoId: versionId,
      });
      return { id: versionId, estado: 'retirada' as const };
    });
  }

  /** Overlay de obligatoriedad (RN-4B.5): solo puede reforzar la base, jamás relajarla. */
  async configurarObligatoriedad(
    plantillaId: string,
    body: { campoCodigo: string; obligatorio: boolean },
  ) {
    return this.runner.runEnTenant(async (trx) => {
      const plantilla = await this.repo.plantillaPorId(trx, plantillaId);
      if (!plantilla) throw new ErrorDeDominio('NO_ENCONTRADO');
      const vigente = await this.repo.versionVigente(trx, plantillaId);
      if (!vigente) throw new ErrorDeDominio('PLANTILLA_NO_VIGENTE');
      const definicion = await this.repo.definicionVersion(trx, vigente.id);
      const campos = this.esquemas.camposDe(definicion!);
      const campo = campos.get(body.campoCodigo);
      if (!campo)
        throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'campo inexistente en la versión vigente');
      if (campo.obligatorio && body.obligatorio === false)
        throw new ErrorDeDominio(
          'SOLICITUD_INVALIDA',
          'no puede relajarse la obligatoriedad de la definición base',
        );
      await this.repo.guardarObligatoriedad(trx, plantillaId, body.campoCodigo, body.obligatorio);
      await this.auditoria.registrar(trx, {
        accion: 'plantilla.configurar_obligatoriedad',
        recursoTipo: 'plantilla_hc',
        recursoId: plantillaId,
      });
      return { campoCodigo: body.campoCodigo, obligatorio: body.obligatorio };
    });
  }
}
