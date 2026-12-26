import { Injectable } from '@nestjs/common';
import Ajv2020 from 'ajv/dist/2020';
import type { ValidateFunction } from 'ajv';
import { CampoDefinicion, DefinicionVersion, SeccionDefinicion } from '../entities/clinica.entity';

/**
 * Generación y validación de JSON Schema (borrador 2020-12) de una versión de
 * plantilla (RN-4B.21, anexo B §7/§8). El esquema es una función pura de la
 * definición y de los catálogos resueltos: como la versión publicada es
 * inmutable, el esquema calculado es estable y equivale al congelado.
 * La resolución de catálogos llega ya aplicada (ajustes del tenant y
 * excluirCodigos se evalúan por campo en la generación, RN-4B.28).
 */

export interface ErrorValidacion {
  puntero: string;
  mensaje: string;
}

type Json = Record<string, unknown>;

function esCatalogo(
  opciones: unknown,
): opciones is { catalogo: string; excluirCodigos?: string[] } {
  return (
    !!opciones &&
    typeof opciones === 'object' &&
    !Array.isArray(opciones) &&
    typeof (opciones as { catalogo?: unknown }).catalogo === 'string'
  );
}

function esListaOpciones(opciones: unknown): opciones is { codigo: string; etiqueta?: string }[] {
  return Array.isArray(opciones);
}

/** Opciones efectivas de un campo: lista literal o catálogo resuelto con exclusiones. */
function opcionesDeCampo(
  campo: CampoDefinicion,
  catalogos: Map<string, string[]>,
): string[] | null {
  const opciones = campo.opciones;
  if (esListaOpciones(opciones)) return opciones.map((o) => o.codigo);
  if (esCatalogo(opciones)) {
    const base = catalogos.get(opciones.catalogo) ?? [];
    const excluir = new Set(opciones.excluirCodigos ?? []);
    return base.filter((c) => !excluir.has(c));
  }
  return null;
}

function subesquemaTexto(validaciones: Json | null, maxDefecto: number): Json {
  const max = (validaciones?.maxLargo as number | undefined) ?? maxDefecto;
  return { type: 'string', maxLength: max };
}

function esquemaSubvalorBilateral(campo: CampoDefinicion, catalogos: Map<string, string[]>): Json {
  const validaciones = campo.validaciones ?? {};
  const subtipo = (validaciones.subtipo as string | undefined) ?? 'texto_corto';
  switch (subtipo) {
    case 'opcion_unica': {
      const opciones = opcionesDeCampo(campo, catalogos);
      return opciones ? { type: 'string', enum: opciones } : { type: 'string' };
    }
    case 'opcion_multiple': {
      const opciones = opcionesDeCampo(campo, catalogos);
      return {
        type: 'array',
        items: opciones ? { type: 'string', enum: opciones } : { type: 'string' },
        uniqueItems: true,
      };
    }
    case 'escala':
      return {
        type: 'integer',
        minimum: (validaciones.min as number | undefined) ?? 0,
        maximum: (validaciones.max as number | undefined) ?? 10,
      };
    case 'texto_largo':
      return subesquemaTexto(validaciones, 4000);
    default:
      return subesquemaTexto(validaciones, 200);
  }
}

function esquemaColumnaTabla(
  columna: Record<string, unknown>,
  catalogos: Map<string, string[]>,
): Json {
  const tipo = columna.tipo as string;
  const opcionesCruda = columna.opciones;
  const sintetico: CampoDefinicion = {
    codigo: (columna.codigo as string) ?? '',
    etiqueta: '',
    tipo,
    orden: 0,
    obligatorio: false,
    opciones: opcionesCruda ?? null,
    validaciones: (columna.validaciones as Json | undefined) ?? null,
    lateralidad: false,
    nucleoDestino: null,
    condicionVisible: null,
  };
  switch (tipo) {
    case 'texto_corto':
      return subesquemaTexto(null, 200);
    case 'texto_largo':
      return subesquemaTexto(null, 2000);
    case 'opcion_unica': {
      const opciones = opcionesDeCampo(sintetico, catalogos);
      return opciones ? { type: 'string', enum: opciones } : { type: 'string' };
    }
    case 'opcion_multiple': {
      const opciones = opcionesDeCampo(sintetico, catalogos);
      return {
        type: 'array',
        items: opciones ? { type: 'string', enum: opciones } : { type: 'string' },
        uniqueItems: true,
      };
    }
    case 'zona_corporal':
      return esquemaZonaCorporal(false);
    default:
      return {};
  }
}

function esquemaZonaCorporal(multiple: boolean): Json {
  const item: Json = {
    type: 'object',
    properties: {
      zona: { type: 'string' },
      lateralidad: { type: 'string', enum: ['izquierdo', 'derecho'] },
    },
    required: ['zona', 'lateralidad'],
    additionalProperties: false,
  };
  return multiple ? { type: 'array', items: item } : item;
}

function esquemaCie10(multiple: boolean): Json {
  const item: Json = {
    type: 'object',
    properties: {
      codigo: { type: 'string' },
      versionCatalogo: { type: 'string' },
      zona: { type: 'string' },
      lateralidad: { type: 'string', enum: ['izquierdo', 'derecho'] },
    },
    required: ['codigo', 'versionCatalogo'],
    additionalProperties: false,
  };
  return multiple ? { type: 'array', items: item, minItems: 1 } : item;
}

/** Esquema JSON de un campo según la tabla de la spec §7. */
export function esquemaDeCampo(campo: CampoDefinicion, catalogos: Map<string, string[]>): Json {
  const validaciones = campo.validaciones ?? {};
  switch (campo.tipo) {
    case 'texto_corto':
      return subesquemaTexto(validaciones, 200);
    case 'texto_largo':
      return subesquemaTexto(validaciones, 4000);
    case 'numero': {
      const esquema: Json = { type: 'number' };
      if (typeof validaciones.min === 'number') esquema.minimum = validaciones.min;
      if (typeof validaciones.max === 'number') esquema.maximum = validaciones.max;
      return esquema;
    }
    case 'fecha':
      return { type: 'string', format: 'date' };
    case 'fecha_hora':
      return { type: 'string', format: 'date-time' };
    case 'booleano':
      return { type: 'boolean' };
    case 'opcion_unica': {
      const opciones = opcionesDeCampo(campo, catalogos);
      return opciones ? { type: 'string', enum: opciones } : { type: 'string' };
    }
    case 'opcion_multiple': {
      const opciones = opcionesDeCampo(campo, catalogos);
      return {
        type: 'array',
        items: opciones ? { type: 'string', enum: opciones } : { type: 'string' },
        uniqueItems: true,
      };
    }
    case 'escala':
      return {
        type: 'integer',
        minimum: (validaciones.min as number | undefined) ?? 0,
        maximum: (validaciones.max as number | undefined) ?? 10,
      };
    case 'bilateral': {
      const sub = esquemaSubvalorBilateral(campo, catalogos);
      return {
        type: 'object',
        properties: {
          izquierdo: sub,
          derecho: sub,
          noAplica: { type: 'boolean' },
        },
        additionalProperties: false,
      };
    }
    case 'zona_corporal':
      return esquemaZonaCorporal(validaciones.multiple === true);
    case 'tabla_repetible': {
      const columnas = (validaciones.columnas as Record<string, unknown>[] | undefined) ?? [];
      const properties: Json = {};
      const required: string[] = [];
      for (const columna of columnas) {
        const codigo = columna.codigo as string;
        properties[codigo] = esquemaColumnaTabla(columna, catalogos);
        if (columna.obligatorio === true) required.push(codigo);
      }
      const esquema: Json = {
        type: 'array',
        items: { type: 'object', properties, required, additionalProperties: false },
      };
      if (typeof validaciones.filasMin === 'number') esquema.minItems = validaciones.filasMin;
      if (typeof validaciones.filasMax === 'number') esquema.maxItems = validaciones.filasMax;
      return esquema;
    }
    case 'cie10':
      return esquemaCie10(validaciones.multiple === true);
    case 'firma':
      return {
        type: 'object',
        properties: { firmaId: { type: 'string', format: 'uuid' } },
        required: ['firmaId'],
        additionalProperties: false,
      };
    case 'adjunto':
      return {
        type: 'array',
        items: {
          type: 'object',
          properties: { adjuntoId: { type: 'string', format: 'uuid' } },
          required: ['adjuntoId'],
          additionalProperties: false,
        },
      };
    default:
      return {};
  }
}

@Injectable()
export class EsquemaPlantillaService {
  private readonly ajv = new Ajv2020({ allErrors: true, strict: false });
  private readonly cacheValidadores = new Map<string, ValidateFunction>();

  /** Todos los campos de la versión, indexados por código. */
  camposDe(definicion: DefinicionVersion): Map<string, CampoDefinicion & { seccion: string }> {
    const mapa = new Map<string, CampoDefinicion & { seccion: string }>();
    for (const seccion of definicion.secciones) {
      for (const campo of seccion.campos) {
        mapa.set(campo.codigo, { ...campo, seccion: seccion.codigo });
      }
    }
    return mapa;
  }

  /**
   * Genera el JSON Schema 2020-12 de la versión (RN-4B.21/§8): required con la
   * obligatoriedad de la definición, additionalProperties false, catálogos ya
   * resueltos en enum fijos. Las condiciones de visibilidad no se expresan en
   * el esquema: se evalúan al cerrar.
   */
  generarEsquema(
    definicion: DefinicionVersion,
    catalogos: Map<string, string[]>,
    obligatoriedadTenant: Set<string> = new Set(),
  ): Json {
    const properties: Json = {};
    const required: string[] = [];
    for (const seccion of definicion.secciones) {
      for (const campo of seccion.campos) {
        properties[campo.codigo] = esquemaDeCampo(campo, catalogos);
        if (campo.obligatorio || obligatoriedadTenant.has(campo.codigo)) {
          required.push(campo.codigo);
        }
      }
    }
    return {
      $schema: 'https://json-schema.org/draft/2020-12/schema',
      type: 'object',
      properties,
      required,
      additionalProperties: false,
    };
  }

  private validadorPara(esquema: Json): ValidateFunction {
    const clave = JSON.stringify(esquema);
    let validador = this.cacheValidadores.get(clave);
    if (!validador) {
      validador = this.ajv.compile(esquema);
      if (this.cacheValidadores.size > 200) this.cacheValidadores.clear();
      this.cacheValidadores.set(clave, validador);
    }
    return validador;
  }

  /**
   * Valida el documento contra el esquema. En modo parcial se ignoran los
   * required (guardado en borrador); en modo completo se exigen, salvo los
   * campos invisibles por condición no cumplida.
   */
  validar(
    esquema: Json,
    documento: Record<string, unknown>,
    modo: 'parcial' | 'completo',
  ): ErrorValidacion[] {
    const efectivo: Json = modo === 'completo' ? esquema : { ...esquema, required: [] };
    const validador = this.validadorPara(efectivo);
    const ok = validador(documento);
    if (ok) return [];
    return (validador.errors ?? []).map((e) => {
      // Los errores de required se reportan sobre el objeto contenedor: el
      // puntero al campo que falta sale de params.missingProperty.
      const faltante =
        e.keyword === 'required'
          ? (e.params as { missingProperty?: string }).missingProperty
          : undefined;
      const puntero = faltante ? `${e.instancePath}/${faltante}` : e.instancePath || '/';
      return {
        puntero,
        mensaje:
          e.keyword === 'required' ? 'falta campo obligatorio' : `${e.message ?? 'valor inválido'}`,
      };
    });
  }

  /**
   * Evalúa la condición de visibilidad declarativa (RN-4B.25) contra el
   * documento actual. Sin condición, el campo es visible.
   */
  esVisible(condicion: unknown, documento: Record<string, unknown>): boolean {
    if (!condicion || typeof condicion !== 'object') return true;
    const c = condicion as { campo?: string; operador?: string; valor?: unknown };
    if (!c.campo || !c.operador) return true;
    const actual = documento[c.campo];
    switch (c.operador) {
      case 'igual':
        return actual === c.valor;
      case 'distinto':
        return actual !== c.valor;
      case 'presente':
        return actual !== undefined && actual !== null;
      case 'ausente':
        return actual === undefined || actual === null;
      default:
        return true;
    }
  }

  /**
   * Campos obligatorios efectivos al cerrar: base OR tenant (RN-4B.5), menos
   * los invisibles por condición no cumplida (RN-4B.6).
   */
  obligatoriosEfectivos(
    definicion: DefinicionVersion,
    obligatoriedadTenant: Set<string>,
    documento: Record<string, unknown>,
  ): string[] {
    const faltantes: string[] = [];
    for (const seccion of definicion.secciones) {
      for (const campo of seccion.campos) {
        if (!campo.obligatorio && !obligatoriedadTenant.has(campo.codigo)) continue;
        if (!this.esVisible(campo.condicionVisible, documento)) continue;
        const valor = documento[campo.codigo];
        if (valor === undefined || valor === null) faltantes.push(campo.codigo);
      }
    }
    return faltantes;
  }

  seccionesDe(definicion: DefinicionVersion): SeccionDefinicion[] {
    return definicion.secciones;
  }
}
