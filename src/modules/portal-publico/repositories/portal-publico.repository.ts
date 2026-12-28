import { Injectable } from '@nestjs/common';
import { Trx } from '../../../database/db-driver';
import {
  FormacionPublicaEntidad,
  PadronItemEntidad,
  PerfilPublicoResumenEntidad,
  TipoFormacion,
} from '../entities/portal-publico.entity';

type FilaPadron = { nombre_completo: string; matricula: string; localidad: string | null };

type FilaPerfil = {
  id: string;
  nombre_completo: string;
  matricula: string;
  estado_habilitacion: PerfilPublicoResumenEntidad['estadoHabilitacion'];
  foto_url: string | null;
  localidad: string | null;
};

type FilaFormacion = {
  tipo: TipoFormacion;
  titulo: string;
  institucion: string;
  fecha: string | Date | null;
  anio: number | null;
  horas: number | null;
  detalle: string | null;
  tiene_respaldo: boolean;
};

function fecha(valor: string | Date | null): string | null {
  if (valor === null) return null;
  const texto = valor instanceof Date ? valor.toISOString() : String(valor);
  return texto.slice(0, 10);
}

function mapearPerfil(f: FilaPerfil): PerfilPublicoResumenEntidad {
  return {
    id: f.id,
    nombreCompleto: f.nombre_completo,
    matricula: f.matricula,
    estadoHabilitacion: f.estado_habilitacion,
    fotoUrl: f.foto_url,
    localidad: f.localidad,
  };
}

function mapearFormacion(f: FilaFormacion): FormacionPublicaEntidad {
  return {
    tipo: f.tipo,
    titulo: f.titulo,
    institucion: f.institucion,
    fecha: fecha(f.fecha),
    anio: f.anio,
    horas: f.horas,
    detalle: f.detalle,
    tieneRespaldo: f.tiene_respaldo,
  };
}

function normalizarMatricula(valor: string): string {
  return valor.trim().toUpperCase();
}

function empiezaPor(valor: string, prefijo: string): boolean {
  return valor.toLowerCase().startsWith(prefijo.toLowerCase());
}

/**
 * Lecturas públicas: siempre a través de funciones SECURITY DEFINER
 * (ADR 0020). Las funciones de lectura son tenant-local: viven en el schema
 * del tenant y se llaman sin calificar porque el search_path ya apunta ahí.
 * La resolución slug→tenant sigue en control plane: `app.tenant_id_por_slug`.
 * Jamás un SELECT directo a `profesionales` ni a `profesionales_datos_personales`
 * desde este módulo.
 */
@Injectable()
export class PortalPublicoRepository {
  async tenantIdPorSlug(trx: Trx, slug: string): Promise<string | null> {
    const filas = await trx.query<{ tenant_id_por_slug: string | null }>(
      'select app.tenant_id_por_slug($1)',
      [slug],
    );
    return filas[0]?.tenant_id_por_slug ?? null;
  }

  /**
   * padron_publico no admite filtros ni paginación (solo devuelve el
   * padrón completo ordenado por nombre): como es un padrón chico, el filtro
   * por q/matrícula, el cursor y el límite se aplican acá en memoria.
   */
  async padron(
    trx: Trx,
    tenantId: string,
    filtro: {
      q?: string;
      matricula?: string;
      despues?: { nombre: string; matricula: string } | null;
      limite: number;
    },
  ): Promise<PadronItemEntidad[]> {
    const filas = await trx.query<FilaPadron>('select * from padron_publico($1)', [tenantId]);
    let items = filas.map((f) => ({
      nombreCompleto: f.nombre_completo,
      matricula: f.matricula,
      localidad: f.localidad,
    }));
    if (filtro.matricula) {
      const buscada = normalizarMatricula(filtro.matricula);
      items = items.filter((i) => normalizarMatricula(i.matricula) === buscada);
    }
    if (filtro.q)
      items = items.filter(
        (i) => empiezaPor(i.nombreCompleto, filtro.q!) || empiezaPor(i.matricula, filtro.q!),
      );
    // Orden determinista por (nombre, matrícula): la función ordena solo por nombre.
    items.sort((a, b) =>
      a.nombreCompleto === b.nombreCompleto
        ? a.matricula.localeCompare(b.matricula)
        : a.nombreCompleto < b.nombreCompleto
          ? -1
          : 1,
    );
    if (filtro.despues)
      items = items.filter(
        (i) =>
          i.nombreCompleto > filtro.despues!.nombre ||
          (i.nombreCompleto === filtro.despues!.nombre && i.matricula > filtro.despues!.matricula),
      );
    return items.slice(0, filtro.limite);
  }

  async perfiles(
    trx: Trx,
    tenantId: string,
    e: {
      q: string | null;
      limite: number;
      despuesNombre: string | null;
      despuesId: string | null;
    },
  ): Promise<PerfilPublicoResumenEntidad[]> {
    const filas = await trx.query<FilaPerfil>(
      'select * from perfiles_publicos($1, $2, $3, $4, $5)',
      [tenantId, e.q, e.limite, e.despuesNombre, e.despuesId],
    );
    return filas.map(mapearPerfil);
  }

  async perfil(
    trx: Trx,
    tenantId: string,
    profesionalId: string,
  ): Promise<PerfilPublicoResumenEntidad | null> {
    const filas = await trx.query<FilaPerfil>('select * from perfil_publico($1, $2)', [
      tenantId,
      profesionalId,
    ]);
    return filas[0] ? mapearPerfil(filas[0]) : null;
  }

  async formaciones(
    trx: Trx,
    tenantId: string,
    profesionalId: string,
  ): Promise<FormacionPublicaEntidad[]> {
    const filas = await trx.query<FilaFormacion>('select * from formaciones_publicas($1, $2)', [
      tenantId,
      profesionalId,
    ]);
    return filas.map(mapearFormacion);
  }
}
