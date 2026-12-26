import { Injectable } from '@nestjs/common';
import { Trx } from '../../../database/db-driver';
import { ErrorDeDominio } from '../../../common/errors/error-de-dominio';
import { TransactionRunner } from '../../../database/transaction-runner';
import { ClinicaRepository } from '../repositories/clinica.repository';

/**
 * Catálogos CIE-10/zonas de la plataforma (control plane, lectura libre para
 * profesionales — RN-4A.6) y catálogos clínicos HC compartidos/tenant.
 * La versión del catálogo se identifica por su edición (texto); hay a lo sumo
 * una activa por sistema.
 */
@Injectable()
export class CatalogosClinicosService {
  constructor(
    private readonly runner: TransactionRunner,
    private readonly repo: ClinicaRepository,
  ) {}

  async versiones() {
    return this.runner.runEnTenant(async (trx) => {
      return trx.query(
        `select sistema, edicion, activa, cargada_en as "cargadaEn", atribucion
         from public.catalogo_versiones order by sistema, edicion`,
      );
    });
  }

  async codigos(filtro: {
    q?: string;
    edicion?: string;
    sistema?: string;
    grupo?: string;
    limite: number;
  }) {
    return this.runner.runEnTenant(async (trx) => {
      const params: unknown[] = [];
      let where = 'where true';
      if (filtro.edicion) {
        params.push(filtro.edicion);
        where += ` and v.edicion = $${params.length}`;
      }
      if (filtro.sistema) {
        params.push(filtro.sistema);
        where += ` and v.sistema = $${params.length}`;
      }
      if (filtro.grupo) {
        params.push(filtro.grupo);
        where += ` and c.grupo = $${params.length}`;
      }
      if (filtro.q && filtro.q.trim().length >= 2) {
        params.push(`%${filtro.q.trim().toLowerCase()}%`);
        where += ` and (lower(c.codigo) like $${params.length} or lower(c.titulo_oms) like $${params.length} or lower(coalesce(c.titulo_es,'')) like $${params.length})`;
      }
      params.push(filtro.limite);
      return trx.query(
        `select c.codigo, c.titulo_oms as "tituloOms", c.titulo_es as "tituloEs",
                c.titulo_es_verificado as "tituloEsVerificado",
                coalesce(c.titulo_es, c.titulo_oms) as descripcion,
                v.sistema, v.edicion as "versionCatalogo", c.asignable, c.grupo
         from public.catalogo_codigos c
         join public.catalogo_versiones v on v.id = c.version_id
         ${where}
         order by c.codigo limit $${params.length}`,
        params,
      );
    });
  }

  async zonas(region?: string) {
    return this.runner.runEnTenant(async (trx) => {
      if (region) {
        return trx.query(
          `select id, codigo, nombre_es as nombre, region, vista, tipo
           from public.catalogo_zonas where activa = true and region = $1 order by orden, codigo`,
          [region],
        );
      }
      return trx.query(
        `select id, codigo, nombre_es as nombre, region, vista, tipo
         from public.catalogo_zonas where activa = true order by orden, codigo`,
      );
    });
  }

  /** Compatibilidad código ↔ tipo de zona (RN-4A.8): true cuando el tipo de
   * zona está entre las usuales del código, o cuando el código no tiene
   * ninguna zona usual catalogada (compatibilidad desconocida no advierte).
   * Nunca bloquea: solo alimenta la advertencia no vinculante. */
  async zonaEsUsual(trx: Trx, codigo: string, zonaTipo: string): Promise<boolean> {
    const filas = await trx.query<{ total: number; coinciden: number }>(
      `select count(*)::int as total,
              count(*) filter (where u.tipo_zona = $2)::int as coinciden
       from public.catalogo_codigo_zonas_usuales u
       join public.catalogo_codigos c on c.id = u.codigo_id
       where c.codigo = $1`,
      [codigo, zonaTipo],
    );
    const fila = filas[0];
    if (!fila || fila.total === 0) return true;
    return fila.coinciden > 0;
  }

  // ------------------------------------------------------ validación semántica
  /** Código existente y asignable en la edición indicada. */
  async codigoAsignable(
    trx: Trx,
    codigo: string,
    edicion: string,
  ): Promise<{ id: string; asignable: boolean } | null> {
    const filas = await trx.query<{ id: string; asignable: boolean }>(
      `select c.id, c.asignable
       from public.catalogo_codigos c
       join public.catalogo_versiones v on v.id = c.version_id
       where c.codigo = $1 and v.edicion = $2 and v.sistema = 'CIE-10'`,
      [codigo, edicion],
    );
    return filas[0] ?? null;
  }

  async versionActiva(trx: Trx, edicion: string): Promise<boolean> {
    const filas = await trx.query<{ ok: boolean }>(
      `select exists(
         select 1 from public.catalogo_versiones
         where edicion = $1 and sistema = 'CIE-10' and activa = true
       ) as ok`,
      [edicion],
    );
    return filas[0]?.ok === true;
  }

  /** Edición activa vigente del sistema CIE-10 (para valores que la omiten). */
  async edicionActiva(trx: Trx): Promise<string | null> {
    const filas = await trx.query<{ edicion: string }>(
      `select edicion from public.catalogo_versiones
       where sistema = 'CIE-10' and activa = true`,
    );
    return filas[0]?.edicion ?? null;
  }

  async zonaPorCodigo(
    trx: Trx,
    codigo: string,
  ): Promise<{ id: string; codigo: string; region: string } | null> {
    const filas = await trx.query<{ id: string; codigo: string; region: string }>(
      `select id, codigo, region
       from public.catalogo_zonas where codigo = $1 and activa = true`,
      [codigo],
    );
    return filas[0] ?? null;
  }

  /** Valida un valor cie10 completo (RN-4B.27): existencia, asignabilidad,
   * edición activa y pareja zona/lateralidad. */
  async validarValorCie10(
    trx: Trx,
    valor: { codigo: string; versionCatalogo: string; zona?: string; lateralidad?: string },
  ): Promise<void> {
    const edicion = valor.versionCatalogo;
    if (!edicion || typeof edicion !== 'string') {
      throw new ErrorDeDominio('RESPUESTAS_INVALIDAS', 'versionCatalogo es obligatoria');
    }
    if (!(await this.versionActiva(trx, edicion))) {
      throw new ErrorDeDominio(
        'RESPUESTAS_INVALIDAS',
        'versionCatalogo no es una edición activa del catálogo CIE-10',
      );
    }
    const existente = await this.codigoAsignable(trx, valor.codigo, edicion);
    if (!existente) throw new ErrorDeDominio('CODIGO_NO_CATALOGADO');
    if (!existente.asignable) throw new ErrorDeDominio('CODIGO_NO_ASIGNABLE');
    const zona = valor.zona && valor.zona.length > 0 ? valor.zona : null;
    const lateralidad =
      valor.lateralidad && valor.lateralidad.length > 0 ? valor.lateralidad : null;
    if ((zona === null) !== (lateralidad === null)) {
      throw new ErrorDeDominio(
        'RESPUESTAS_INVALIDAS',
        'zona y lateralidad se informan juntas o no se informan',
      );
    }
    if (zona && !(await this.zonaPorCodigo(trx, zona))) {
      throw new ErrorDeDominio('ZONA_NO_CATALOGADA');
    }
  }

  // ------------------------------------------------------------ catálogos HC
  /** Catálogo HC resuelto con el pipeline RN-4B.14: plataforma + tenant →
   * ocultar/desactivar → renombrar → reordenar. */
  async listarCatalogoHc(catalogo: string) {
    return this.runner.runEnTenant(async (trx) => {
      const base = await trx.query<{
        codigo: string;
        etiqueta: string;
        ambito: string | null;
        orden: number;
        origen: string;
        activo: boolean;
      }>(
        `select * from (
           select i.codigo, i.etiqueta, i.ambito, i.orden, 'plataforma' as origen, i.activo
           from public.catalogo_hc_items i
           join public.catalogos_hc c on c.id = i.catalogo_id
           where c.codigo = $1
           union all
           select t.codigo, t.etiqueta, t.ambito, t.orden, 'tenant' as origen, t.activo
           from catalogo_hc_items_tenant t
           where t.catalogo_codigo = $1 and t.eliminado_en is null
         ) u`,
        [catalogo],
      );
      if (base.length === 0) throw new ErrorDeDominio('NO_ENCONTRADO');
      const ajustes = await trx.query<{
        item_codigo: string;
        accion: string;
        etiqueta: string | null;
        orden: number | null;
      }>(
        `select item_codigo, accion, etiqueta, orden
         from catalogo_hc_ajustes where catalogo_codigo = $1 order by creado_en`,
        [catalogo],
      );
      const ocultos = new Set<string>();
      const desactivados = new Set<string>();
      const renombres = new Map<string, string>();
      const reordenes = new Map<string, number>();
      for (const ajuste of ajustes) {
        if (ajuste.accion === 'ocultar') ocultos.add(ajuste.item_codigo);
        if (ajuste.accion === 'desactivar') desactivados.add(ajuste.item_codigo);
        if (ajuste.accion === 'renombrar' && ajuste.etiqueta)
          renombres.set(ajuste.item_codigo, ajuste.etiqueta);
        if (ajuste.accion === 'reordenar' && typeof ajuste.orden === 'number')
          reordenes.set(ajuste.item_codigo, ajuste.orden);
      }
      return base
        .map((i) => ({
          ...i,
          visible: !ocultos.has(i.codigo),
          activo: i.activo !== false && !desactivados.has(i.codigo),
          etiqueta: renombres.get(i.codigo) ?? i.etiqueta,
          orden: reordenes.get(i.codigo) ?? i.orden,
        }))
        .sort((a, b) => a.orden - b.orden);
    });
  }

  private async catalogoBase(trx: Trx, catalogo: string) {
    const filas = await trx.query<{ codigo: string; cerrado: boolean }>(
      `select codigo, cerrado from public.catalogos_hc where codigo = $1`,
      [catalogo],
    );
    return filas[0] ?? null;
  }

  /** PUT de ajustes del tenant sobre ítems base (RN-4B.10 a 4B.12): ocultar,
   * renombrar, reordenar y desactivar son append-only por ítem/acción y se
   * aplican en orden determinístico en la resolución. El catálogo cerrado de
   * clasificación de diabetes nunca se ajusta (RN-4B.29). */
  async configurarAjustes(
    catalogo: string,
    ajustes: Array<{ itemCodigo: string; accion: string; etiqueta?: string; orden?: number }>,
  ) {
    if (!Array.isArray(ajustes) || ajustes.length === 0)
      throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'ajustes es obligatorio');
    for (const ajuste of ajustes) {
      if (!['ocultar', 'renombrar', 'reordenar', 'desactivar'].includes(ajuste.accion))
        throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'accion inválida');
      if (ajuste.accion === 'renombrar' && !ajuste.etiqueta?.trim())
        throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'renombrar exige etiqueta');
      if (ajuste.accion === 'reordenar' && typeof ajuste.orden !== 'number')
        throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'reordenar exige orden numérico');
    }
    return this.runner.runEnTenant(async (trx) => {
      const base = await this.catalogoBase(trx, catalogo);
      if (!base) throw new ErrorDeDominio('NO_ENCONTRADO');
      if (base.cerrado) throw new ErrorDeDominio('CATALOGO_CERRADO');
      for (const ajuste of ajustes) {
        // El ítem debe existir en el catálogo base: los ajustes nunca crean.
        const existe = await trx.query<{ ok: boolean }>(
          `select exists(
             select 1 from public.catalogo_hc_items i
             join public.catalogos_hc c on c.id = i.catalogo_id
             where c.codigo = $1 and i.codigo = $2
           ) as ok`,
          [catalogo, ajuste.itemCodigo],
        );
        if (!existe[0]?.ok) throw new ErrorDeDominio('REFERENCIA_INVALIDA');
        await trx.query(
          `insert into catalogo_hc_ajustes (tenant_id, catalogo_codigo, item_codigo, accion, etiqueta, orden)
           values ((select app.current_tenant_id()), $1, $2, $3, $4, $5)
           on conflict (tenant_id, catalogo_codigo, item_codigo, accion) do nothing`,
          [
            catalogo,
            ajuste.itemCodigo,
            ajuste.accion,
            ajuste.etiqueta ?? null,
            ajuste.orden ?? null,
          ],
        );
      }
      return this.listarCatalogoHc(catalogo);
    });
  }

  /** Ítem propio del tenant (RN-4B.9): nunca reutiliza códigos reservados de
   * la plataforma ni del catálogo cerrado de diabetes. */
  async crearItemTenant(
    catalogo: string,
    body: { codigo: string; etiqueta: string; orden?: number; ambito?: string },
  ) {
    if (!/^[a-z][a-z0-9_]{2,60}$/.test(body.codigo ?? ''))
      throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'codigo debe ser snake_case');
    if (!body.etiqueta?.trim())
      throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'etiqueta obligatoria');
    const RESERVADOS = [
      'sin_diabetes',
      'diabetes_insulinodependiente',
      'diabetes_no_insulinodependiente',
      'diabetes_no_informado',
    ];
    if (RESERVADOS.includes(body.codigo))
      throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'código reservado por la plataforma');
    return this.runner.runEnTenant(async (trx) => {
      const base = await this.catalogoBase(trx, catalogo);
      if (!base) throw new ErrorDeDominio('NO_ENCONTRADO');
      if (base.cerrado) throw new ErrorDeDominio('CATALOGO_CERRADO');
      const existente = await trx.query<{ ok: boolean }>(
        `select exists(
           select 1 from public.catalogo_hc_items i
           join public.catalogos_hc c on c.id = i.catalogo_id
           where c.codigo = $1 and i.codigo = $2
         ) as ok`,
        [catalogo, body.codigo],
      );
      if (existente[0]?.ok) throw new ErrorDeDominio('CONFLICTO', 'el código ya existe en la base');
      const filas = await trx.query<{ id: string }>(
        `insert into catalogo_hc_items_tenant (tenant_id, catalogo_codigo, codigo, etiqueta, orden, ambito)
         values ((select app.current_tenant_id()), $1, $2, $3, $4, $5)
         on conflict (tenant_id, catalogo_codigo, codigo) do nothing
         returning id`,
        [catalogo, body.codigo, body.etiqueta.trim(), body.orden ?? 100, body.ambito ?? null],
      );
      if (!filas[0]) throw new ErrorDeDominio('CONFLICTO', 'el código ya existe en el tenant');
      return { id: filas[0].id, codigo: body.codigo };
    });
  }
}
