import { Injectable } from '@nestjs/common';
import { ErrorDeDominio } from '../../../common/errors/error-de-dominio';
import { TransactionRunner } from '../../../database/transaction-runner';
import { Sesion } from '../../../common/contexto/contexto-request';
import { AuditoriaService } from '../../auditoria/auditoria.service';
import { ClinicaRepository } from '../repositories/clinica.repository';
import { AfeccionVigenteEntidad } from '../entities/clinica.entity';
import { CatalogosClinicosService } from './catalogos-clinicos.service';
import { HistoriasService } from './historias.service';
import { randomUUID } from 'node:crypto';

const SEVERIDADES = ['leve', 'moderada', 'severa', 'no_especificada'] as const;

/**
 * Afecciones codificadas CIE-10 como linaje de eventos (anexo A): alta,
 * actualización, resolución y anulación son eventos nuevos; nunca hay UPDATE
 * ni DELETE (RN-4A.3). Cada evento repite los valores completos posteriores
 * al cambio, así el estado vigente es el último evento del linaje.
 */
@Injectable()
export class AfeccionesService {
  constructor(
    private readonly runner: TransactionRunner,
    private readonly repo: ClinicaRepository,
    private readonly auditoria: AuditoriaService,
    private readonly catalogos: CatalogosClinicosService,
    private readonly historias: HistoriasService,
  ) {}

  private async historiaPropia(
    trx: Parameters<Parameters<TransactionRunner['runEnTenant']>[0]>[0],
    historiaId: string,
    profesionalId: string,
  ) {
    const historia = await this.repo.historiaPorId(trx, historiaId);
    if (!historia || historia.profesionalId !== profesionalId) {
      throw new ErrorDeDominio('NO_ENCONTRADO');
    }
    return historia;
  }

  private async validarCodigoZona(
    trx: Parameters<Parameters<TransactionRunner['runEnTenant']>[0]>[0],
    codigo: string,
    versionCatalogo: string,
    zonaCodigo: string,
    lateralidad: string,
  ) {
    const existente = await this.catalogos.codigoAsignable(trx, codigo, versionCatalogo);
    if (!existente) throw new ErrorDeDominio('CODIGO_NO_CATALOGADO');
    if (!existente.asignable) throw new ErrorDeDominio('CODIGO_NO_ASIGNABLE');
    const zona = await this.catalogos.zonaPorCodigo(trx, zonaCodigo);
    if (!zona) throw new ErrorDeDominio('ZONA_NO_CATALOGADA');
    if (!['izquierdo', 'derecho'].includes(lateralidad))
      throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'lateralidad inválida');
    return { zona, codigoId: existente.id };
  }

  async alta(
    historiaId: string,
    body: {
      codigo: string;
      versionCatalogo: string;
      zona: string;
      lateralidad: string;
      severidad?: string;
      nota?: string;
      entradaId?: string;
      fechaAtencion: string;
    },
    sesion: Sesion,
  ) {
    const profesionalId = this.historias.profesionalDeSesion(sesion);
    if (body.severidad && !SEVERIDADES.includes(body.severidad as (typeof SEVERIDADES)[number]))
      throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'severidad inválida');
    return this.runner.runEnTenant(async (trx) => {
      await this.historiaPropia(trx, historiaId, profesionalId);
      const { zona, codigoId } = await this.validarCodigoZona(
        trx,
        body.codigo,
        body.versionCatalogo,
        body.zona,
        body.lateralidad,
      );
      if (body.entradaId) {
        const entrada = await this.repo.entradaPorId(trx, body.entradaId);
        if (!entrada || entrada.historiaId !== historiaId)
          throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'entradaId no pertenece a la historia');
      }
      // RN-4A.8: compatibilidad código ↔ tipo de zona, no bloqueante.
      const zonaTipo = await trx.query<{ tipo: string }>(
        'select tipo from public.catalogo_zonas where id = $1',
        [zona.id],
      );
      const advertencias: { codigo: string }[] = [];
      if (zonaTipo[0]) {
        const usual = await this.catalogos.zonaEsUsual(trx, body.codigo, zonaTipo[0].tipo);
        if (!usual) advertencias.push({ codigo: 'ZONA_INUSUAL' });
      }
      const afeccionId = randomUUID();
      const evento = await this.repo.registrarEventoAfeccion(trx, {
        historiaId,
        afeccionId,
        tipo: 'registrada',
        zonaId: zona.id,
        codigoId,
        lateralidad: body.lateralidad,
        severidad: body.severidad ?? 'no_especificada',
        nota: body.nota?.slice(0, 1000) ?? null,
        motivo: null,
        entradaId: body.entradaId ?? null,
        fechaAtencion: body.fechaAtencion,
        profesionalId,
      });
      await this.auditoria.registrar(trx, {
        accion: 'afeccion.registrar',
        recursoTipo: 'afeccion',
        recursoId: afeccionId,
      });
      return { afeccionId, eventoId: evento.id, seq: evento.seq, advertencias };
    });
  }

  /** Evento de linaje según el contrato del anexo A: el cliente envía
   * `actualizar`/`resolver`/`anular` y el evento persistido es
   * `actualizada`/`resuelta`/`anulada` (RN-4A.3/RN-4A.4). */
  async evento(
    historiaId: string,
    afeccionId: string,
    body: {
      tipo: 'actualizar' | 'resolver' | 'anular';
      motivo?: string;
      severidad?: string;
      nota?: string;
      fechaAtencion?: string;
    },
    sesion: Sesion,
  ) {
    const tipo = (
      body.tipo === 'actualizar' ? 'actualizada' : body.tipo === 'resolver' ? 'resuelta' : 'anulada'
    ) as 'actualizada' | 'resuelta' | 'anulada';
    const profesionalId = this.historias.profesionalDeSesion(sesion);
    // RN-4A.4: anulada/actualizada exigen motivo de 1 a 300; resuelta lo admite.
    if ((tipo === 'actualizada' || tipo === 'anulada') && (!body.motivo || !body.motivo.trim()))
      throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'motivo es obligatorio');
    if (body.motivo && body.motivo.length > 300)
      throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'motivo admite hasta 300 caracteres');
    if (body.severidad && !SEVERIDADES.includes(body.severidad as (typeof SEVERIDADES)[number]))
      throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'severidad inválida');
    return this.runner.runEnTenant(async (trx) => {
      await this.historiaPropia(trx, historiaId, profesionalId);
      const vigente = await this.repo.afeccionVigente(trx, historiaId, afeccionId);
      if (!vigente) throw new ErrorDeDominio('NO_ENCONTRADO');
      // RN-4A.4: actualizar/resolver/anular exigen linaje vigente.
      if (vigente.estado !== 'vigente') throw new ErrorDeDominio('AFECCION_NO_VIGENTE');
      const evento = await this.repo.registrarEventoAfeccion(trx, {
        historiaId,
        afeccionId,
        tipo,
        zonaId: vigente.zonaId,
        codigoId: vigente.codigoId,
        lateralidad: vigente.lateralidad,
        severidad:
          tipo === 'actualizada' ? (body.severidad ?? vigente.severidad) : vigente.severidad,
        nota: tipo === 'actualizada' ? (body.nota?.slice(0, 1000) ?? vigente.nota) : vigente.nota,
        motivo: body.motivo ?? null,
        entradaId: vigente.entradaId,
        fechaAtencion: body.fechaAtencion ?? vigente.fechaAtencion,
        profesionalId,
      });
      await this.auditoria.registrar(trx, {
        accion: `afeccion.${tipo === 'actualizada' ? 'actualizar' : tipo === 'resuelta' ? 'resolver' : 'anular'}`,
        recursoTipo: 'afeccion',
        recursoId: afeccionId,
      });
      return { afeccionId, eventoId: evento.id, seq: evento.seq };
    });
  }

  /** Enriquecimiento compartido: zona/código del catálogo de plataforma por id. */
  private async enriquecer(
    trx: Parameters<Parameters<TransactionRunner['runEnTenant']>[0]>[0],
    filas: AfeccionVigenteEntidad[],
  ) {
    const zonas = await trx.query<{ id: string; codigo: string }>(
      'select id, codigo from public.catalogo_zonas where id = any($1::uuid[])',
      [[...new Set(filas.map((f) => f.zonaId))]],
    );
    const codigos = await trx.query<{
      id: string;
      codigo: string;
      tituloOms: string;
      tituloEs: string | null;
      tituloEsVerificado: boolean;
      grupo: string;
      edicion: string;
    }>(
      `select c.id, c.codigo, c.titulo_oms as "tituloOms", c.titulo_es as "tituloEs",
              c.titulo_es_verificado as "tituloEsVerificado", c.grupo, v.edicion
       from public.catalogo_codigos c
       join public.catalogo_versiones v on v.id = c.version_id
       where c.id = any($1::uuid[])`,
      [[...new Set(filas.map((f) => f.codigoId))]],
    );
    const zonaPorId = new Map(zonas.map((z) => [z.id, z.codigo]));
    const codigoPorId = new Map(codigos.map((c) => [c.id, c]));
    return { zonaPorId, codigoPorId };
  }

  async listar(
    historiaId: string,
    filtro: {
      estado?: string;
      grupo?: string;
      codigo?: string;
      zona?: string;
      lateralidad?: string;
      desde?: string;
    },
    sesion: Sesion,
  ) {
    const profesionalId = this.historias.profesionalDeSesion(sesion);
    return this.runner.runEnTenant(async (trx) => {
      await this.historiaPropia(trx, historiaId, profesionalId);
      const filas = await this.repo.afeccionesDeHistoria(
        trx,
        historiaId,
        filtro.estado === 'vigente',
      );
      const { zonaPorId, codigoPorId } = await this.enriquecer(trx, filas);
      const desde = filtro.desde ? Number(filtro.desde) : null;
      if (filtro.desde && (!Number.isFinite(desde) || desde! < 0)) {
        throw new ErrorDeDominio('SOLICITUD_INVALIDA');
      }
      return filas
        .map((f) => {
          const codigo = codigoPorId.get(f.codigoId);
          return {
            afeccionId: f.afeccionId,
            seq: f.seq,
            estado: f.estado,
            zona: zonaPorId.get(f.zonaId) ?? null,
            codigo: codigo?.codigo ?? null,
            grupo: codigo?.grupo ?? null,
            tituloOms: codigo?.tituloOms ?? null,
            tituloEs: codigo?.tituloEs ?? null,
            tituloEsVerificado: codigo?.tituloEsVerificado ?? false,
            versionCatalogo: codigo?.edicion ?? null,
            lateralidad: f.lateralidad,
            severidad: f.severidad,
            nota: f.nota,
            fechaAtencion: f.fechaAtencion,
            actualizadaEn: f.actualizadaEn,
          };
        })
        .filter((f) => (filtro.estado ? f.estado === filtro.estado : true))
        .filter((f) => (filtro.grupo ? f.grupo === filtro.grupo : true))
        .filter((f) => (filtro.codigo ? f.codigo === filtro.codigo : true))
        .filter((f) => (filtro.zona ? f.zona === filtro.zona : true))
        .filter((f) => (filtro.lateralidad ? f.lateralidad === filtro.lateralidad : true))
        .filter((f) => (desde !== null ? f.seq > desde : true));
    });
  }

  /** Conteos de vigentes por grupo y por código/lado, con la seq de frescura
   * del linaje (anexo A §8). Nunca incluye resueltas ni anuladas. */
  async resumen(historiaId: string, sesion: Sesion) {
    const profesionalId = this.historias.profesionalDeSesion(sesion);
    return this.runner.runEnTenant(async (trx) => {
      await this.historiaPropia(trx, historiaId, profesionalId);
      const vigentes = await this.repo.afeccionesDeHistoria(trx, historiaId, true);
      const { codigoPorId } = await this.enriquecer(trx, vigentes);
      const porGrupo = new Map<string, number>();
      const porCodigo = new Map<
        string,
        { codigo: string; lateralidad: string; vigentes: number }
      >();
      for (const f of vigentes) {
        const c = codigoPorId.get(f.codigoId);
        if (c?.grupo) porGrupo.set(c.grupo, (porGrupo.get(c.grupo) ?? 0) + 1);
        if (c?.codigo && f.lateralidad) {
          const clave = `${c.codigo}|${f.lateralidad}`;
          const actual = porCodigo.get(clave) ?? {
            codigo: c.codigo,
            lateralidad: f.lateralidad,
            vigentes: 0,
          };
          actual.vigentes += 1;
          porCodigo.set(clave, actual);
        }
      }
      const seqFilas = await trx.query<{ max: string | null }>(
        'select max(seq)::text as max from afecciones_eventos where historia_id = $1',
        [historiaId],
      );
      await this.auditoria.registrar(trx, {
        accion: 'afeccion.consultar',
        recursoTipo: 'historia_clinica',
        recursoId: historiaId,
      });
      return {
        porGrupo: [...porGrupo.entries()]
          .map(([grupo, n]) => ({ grupo, vigentes: n }))
          .sort((a, b) => a.grupo.localeCompare(b.grupo)),
        porCodigo: [...porCodigo.values()].sort(
          (a, b) => a.codigo.localeCompare(b.codigo) || a.lateralidad.localeCompare(b.lateralidad),
        ),
        seqActual: Number(seqFilas[0]?.max ?? 0),
      };
    });
  }

  /** Detalle de una afección con el historial completo de su linaje (anexo A §8).
   * Afección de otra historia o inexistente → 404 uniforme. */
  async obtenerAfeccion(historiaId: string, afeccionId: string, sesion: Sesion) {
    const profesionalId = this.historias.profesionalDeSesion(sesion);
    return this.runner.runEnTenant(async (trx) => {
      await this.historiaPropia(trx, historiaId, profesionalId);
      const vigente = (await this.repo.afeccionesDeHistoria(trx, historiaId, false)).find(
        (f) => f.afeccionId === afeccionId,
      );
      if (!vigente) throw new ErrorDeDominio('NO_ENCONTRADO');
      const eventos = await trx.query<{
        id: string;
        seq: string;
        tipo: string;
        motivo: string | null;
        severidad: string | null;
        nota: string | null;
        fechaAtencion: string;
        creadoEn: string;
      }>(
        `select id, seq::text as seq, tipo, motivo, severidad, nota,
                fecha_atencion::text as "fechaAtencion", creado_en as "creadoEn"
         from afecciones_eventos
         where historia_id = $1 and afeccion_id = $2
         order by seq`,
        [historiaId, afeccionId],
      );
      const { zonaPorId, codigoPorId } = await this.enriquecer(trx, [vigente]);
      const codigo = codigoPorId.get(vigente.codigoId);
      return {
        afeccionId: vigente.afeccionId,
        seq: vigente.seq,
        estado: vigente.estado,
        zona: zonaPorId.get(vigente.zonaId) ?? null,
        codigo: codigo?.codigo ?? null,
        grupo: codigo?.grupo ?? null,
        tituloOms: codigo?.tituloOms ?? null,
        tituloEs: codigo?.tituloEs ?? null,
        tituloEsVerificado: codigo?.tituloEsVerificado ?? false,
        versionCatalogo: codigo?.edicion ?? null,
        lateralidad: vigente.lateralidad,
        severidad: vigente.severidad,
        nota: vigente.nota,
        fechaAtencion: vigente.fechaAtencion,
        actualizadaEn: vigente.actualizadaEn,
        eventos,
      };
    });
  }

  /**
   * Mapa 3D consolidado (RN-4A.13/4A.14/4A.15): marcas de afecciones vigentes
   * y diagnósticos no anulados de encuentros cerrados, con datos mínimos de
   * render. Nunca infiere anatomía desde el código CIE-10: sin zona explícita
   * la marca no se emite.
   */
  async marcasMapa3d(
    historiaId: string,
    filtro: { origen?: string; encuentroId?: string; limite?: string; cursor?: string },
    sesion: Sesion,
  ) {
    const profesionalId = this.historias.profesionalDeSesion(sesion);
    return this.runner.runEnTenant(async (trx) => {
      await this.historiaPropia(trx, historiaId, profesionalId);
      // RN-4A.20: origen repetible o separada por comas; por defecto ambos.
      const origenes = new Set(
        (filtro.origen ?? 'afeccion,diagnostico')
          .split(',')
          .map((o) => o.trim())
          .filter(Boolean),
      );
      for (const o of origenes)
        if (o !== 'afeccion' && o !== 'diagnostico') throw new ErrorDeDominio('SOLICITUD_INVALIDA');

      // RN-4A.20: un encuentroId que no pertenece a la historia es 422.
      if (filtro.encuentroId) {
        const pertenece = await trx.query<{ id: string }>(
          'select id from encuentros where tenant_id = (select app.current_tenant_id()) and id = $1 and historia_id = $2',
          [filtro.encuentroId, historiaId],
        );
        if (pertenece.length === 0) throw new ErrorDeDominio('REFERENCIA_INVALIDA');
      }

      // PGlite devuelve timestamptz como Date: normalizo a ISO para ordenar,
      // paginar por cursor y serializar de forma consistente.
      const iso = (v: unknown): string => (v instanceof Date ? v.toISOString() : String(v ?? ''));
      type Marca = {
        origen: 'afeccion' | 'diagnostico';
        origenId: string;
        sistema: 'CIE-10';
        codigo: string;
        grupo: string | null;
        tituloOms: string | null;
        tituloEs: string | null;
        tituloEsVerificado: boolean;
        versionCatalogo: string | null;
        zonaCodigo: string | null;
        lateralidad: string | null;
        severidad: string | null;
        encuentroId: string | null;
        entradaId: string | null;
        registradoEn: string;
      };
      const marcas: Marca[] = [];

      if (origenes.has('afeccion')) {
        // RN-4A.17: solo afecciones vigentes; la ubicación nunca se infiere.
        const params: unknown[] = [historiaId];
        let extraEntrada = '';
        if (filtro.encuentroId) {
          // Con encuentroId las afecciones solo entran si su entrada pertenece a ese encuentro.
          params.push(filtro.encuentroId);
          extraEntrada = ' and e.encuentro_id = $2::uuid';
        }
        const vigentes = await trx.query<
          AfeccionVigenteEntidad & { encuentroIdDeEntrada: string | null }
        >(
          `select v.afeccion_id as "afeccionId", v.seq, v.historia_id as "historiaId", v.estado,
                  v.zona_id as "zonaId", v.codigo_id as "codigoId", v.lateralidad, v.severidad,
                  v.nota, v.entrada_id as "entradaId", v.fecha_atencion::text as "fechaAtencion",
                  v.profesional_id as "profesionalId", v.actualizada_en as "actualizadaEn",
                  e.encuentro_id as "encuentroIdDeEntrada"
           from afecciones_vigentes v
           left join entradas_historia e
             on e.tenant_id = v.tenant_id and e.id = v.entrada_id
           where v.historia_id = $1 and v.estado = 'vigente' ${extraEntrada}
           order by v.seq`,
          params,
        );
        const { zonaPorId, codigoPorId } = await this.enriquecer(trx, vigentes);
        for (const f of vigentes) {
          const c = codigoPorId.get(f.codigoId);
          marcas.push({
            origen: 'afeccion',
            origenId: f.afeccionId,
            sistema: 'CIE-10',
            codigo: c?.codigo ?? '',
            grupo: c?.grupo ?? null,
            tituloOms: c?.tituloOms ?? null,
            tituloEs: c?.tituloEs ?? null,
            tituloEsVerificado: c?.tituloEsVerificado ?? false,
            versionCatalogo: c?.edicion ?? null,
            zonaCodigo: zonaPorId.get(f.zonaId) ?? null,
            lateralidad: f.lateralidad,
            severidad: f.severidad,
            encuentroId: f.encuentroIdDeEntrada,
            entradaId: f.entradaId,
            registradoEn: iso(f.actualizadaEn),
          });
        }
      }

      if (origenes.has('diagnostico')) {
        const params: unknown[] = [historiaId];
        let extra = '';
        if (filtro.encuentroId) {
          params.push(filtro.encuentroId);
          extra = ' and d.encuentro_id = $2';
        }
        const diagnosticos = await trx.query<{
          id: string;
          encuentroId: string;
          codigo: string;
          versionCatalogo: string;
          zonaCodigo: string | null;
          lateralidad: string | null;
          registradoEn: string;
        }>(
          `select d.id, d.encuentro_id as "encuentroId", d.codigo,
                  d.version_catalogo as "versionCatalogo", d.zona_codigo as "zonaCodigo",
                  d.lateralidad, d.creado_en as "registradoEn"
           from hc_diagnosticos d
           join encuentros e on e.tenant_id = d.tenant_id and e.id = d.encuentro_id
           where d.historia_id = $1 and d.anulado_en is null and e.estado = 'cerrado' ${extra}`,
          params,
        );
        const codigosTexto = [...new Set(diagnosticos.map((d) => d.codigo))];
        const grupos = codigosTexto.length
          ? await trx.query<{
              codigo: string;
              grupo: string;
              tituloOms: string;
              tituloEs: string | null;
              tituloEsVerificado: boolean;
            }>(
              `select codigo, grupo, titulo_oms as "tituloOms", titulo_es as "tituloEs",
                      titulo_es_verificado as "tituloEsVerificado"
               from public.catalogo_codigos where codigo = any($1::text[])`,
              [codigosTexto],
            )
          : [];
        const porTexto = new Map(grupos.map((g) => [g.codigo, g]));
        for (const d of diagnosticos) {
          const g = porTexto.get(d.codigo);
          // RN-4A.19: sin zona informada la marca sale con zona/lateralidad null
          // («sin ubicación»); jamás se infiere anatomía del código.
          marcas.push({
            origen: 'diagnostico',
            origenId: d.id,
            sistema: 'CIE-10',
            codigo: d.codigo,
            grupo: g?.grupo ?? null,
            tituloOms: g?.tituloOms ?? null,
            tituloEs: g?.tituloEs ?? null,
            tituloEsVerificado: g?.tituloEsVerificado ?? false,
            versionCatalogo: d.versionCatalogo,
            zonaCodigo: d.zonaCodigo,
            lateralidad: d.zonaCodigo ? d.lateralidad : null,
            severidad: null,
            encuentroId: d.encuentroId,
            entradaId: null,
            registradoEn: iso(d.registradoEn),
          });
        }
      }

      // RN-4A.20: orden estable registradoEn descendente, luego origen y origenId.
      marcas.sort(
        (a, b) =>
          b.registradoEn.localeCompare(a.registradoEn) ||
          a.origen.localeCompare(b.origen) ||
          a.origenId.localeCompare(b.origenId),
      );

      // Paginación estándar RN-0.27 con cursor opaco keyset sobre la tupla de orden.
      const limite = Math.min(Math.max(Number(filtro.limite) || 50, 1), 200);
      let desde = 0;
      if (filtro.cursor) {
        try {
          const decodificado = JSON.parse(
            Buffer.from(filtro.cursor, 'base64url').toString('utf8'),
          ) as { r: string; o: string; i: string };
          const indice = marcas.findIndex(
            (m) =>
              m.registradoEn === decodificado.r &&
              m.origen === decodificado.o &&
              m.origenId === decodificado.i,
          );
          if (indice < 0) throw new Error('cursor fuera de la página');
          desde = indice + 1;
        } catch {
          throw new ErrorDeDominio('SOLICITUD_INVALIDA');
        }
      }
      const pagina = marcas.slice(desde, desde + limite);
      const ultima = pagina.at(-1);
      const hayMas = desde + limite < marcas.length;
      await this.auditoria.registrar(trx, {
        accion: 'historia.consultar_mapa',
        recursoTipo: 'historia_clinica',
        recursoId: historiaId,
      });
      return {
        datos: pagina,
        siguienteCursor:
          hayMas && ultima
            ? Buffer.from(
                JSON.stringify({ r: ultima.registradoEn, o: ultima.origen, i: ultima.origenId }),
              ).toString('base64url')
            : null,
      };
    });
  }
}
