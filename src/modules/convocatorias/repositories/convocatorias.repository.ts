import { Injectable } from '@nestjs/common';
import { ErrorDeDominio } from '../../../common/errors/error-de-dominio';
import { ErrorDeBaseDeDatos } from '../../../database/errores-base-de-datos';
import { Trx } from '../../../database/db-driver';
import {
  ComprobanteInternoEntidad,
  ConvocatoriaEntidad,
  DestinatarioConvocatoria,
  DisertanteAsignadoEntidad,
  DisertanteEntidad,
  EstadoInscripcion,
  InscripcionEntidad,
  TipoInscripto,
} from '../entities/convocatorias.entity';

function iso(valor: unknown): string {
  if (valor instanceof Date) return valor.toISOString();
  return new Date(String(valor)).toISOString();
}

function isoNulo(valor: unknown): string | null {
  return valor === null || valor === undefined ? null : iso(valor);
}

function textoNulo(valor: unknown): string | null {
  return valor === null || valor === undefined ? null : String(valor);
}

/**
 * PGlite entrega el error crudo dentro de la transacción y el driver lo
 * normaliza a ErrorDeBaseDeDatos al hacer rollback: se reconocen ambas formas,
 * igual que en tipos-documento.repository.
 */
function esUnicidad(error: unknown): boolean {
  if (error instanceof ErrorDeBaseDeDatos) return error.codigo === '23505';
  return (error as { code?: unknown })?.code === '23505';
}

type FilaContenido = {
  id: string;
  tipo: string;
  titulo: string;
  publicado: boolean;
};

export type ContenidoCurso = {
  id: string;
  tipo: string;
  titulo: string;
  publicado: boolean;
};

type FilaDisertante = {
  id: string;
  profesional_id: string | null;
  nombre_completo: string;
  titulo_profesional: string | null;
  presentacion: string | null;
  created_at: unknown;
  updated_at: unknown;
  orden?: number;
};

type FilaConvocatoria = {
  id: string;
  contenido_id: string;
  apertura: unknown;
  cierre: unknown;
  cupo: number | null;
  destinatarios: string[];
  costo: unknown;
  created_at: unknown;
  updated_at: unknown;
};

type FilaComprobante = {
  comp_id: string | null;
  comp_inscripcion_id: string | null;
  comp_movimiento_id: string | null;
  comp_numero: unknown;
  comp_emitido_en: unknown;
  comp_nombre_inscripto: string | null;
  comp_curso_titulo: string | null;
  comp_monto: unknown;
  comp_medio_pago: string | null;
};

type FilaInscripcion = FilaComprobante & {
  id: string;
  convocatoria_id: string;
  contenido_id: string;
  curso_titulo: string;
  tipo_inscripto: TipoInscripto;
  profesional_id: string | null;
  nombre_completo: string;
  email: string | null;
  telefono: string | null;
  estado: EstadoInscripcion;
  movimiento_id: string | null;
  registrada_por: string | null;
  created_at: unknown;
  cancelada_en: unknown;
  motivo_cancelacion: string | null;
  costo: unknown;
};

function disertante(f: FilaDisertante): DisertanteEntidad {
  return {
    id: f.id,
    profesionalId: f.profesional_id,
    nombreCompleto: f.nombre_completo,
    tituloProfesional: f.titulo_profesional,
    presentacion: f.presentacion,
    esExterno: f.profesional_id === null,
    creadoEn: iso(f.created_at),
    actualizadoEn: iso(f.updated_at),
  };
}

function convocatoria(f: FilaConvocatoria): ConvocatoriaEntidad {
  return {
    id: f.id,
    contenidoId: f.contenido_id,
    apertura: iso(f.apertura),
    cierre: iso(f.cierre),
    cupo: f.cupo === null ? null : Number(f.cupo),
    destinatarios: f.destinatarios as DestinatarioConvocatoria[],
    costo: textoNulo(f.costo),
    creadoEn: iso(f.created_at),
    actualizadoEn: iso(f.updated_at),
  };
}

function comprobante(f: FilaComprobante): ComprobanteInternoEntidad | null {
  if (!f.comp_id) return null;
  return {
    id: f.comp_id,
    inscripcionId: f.comp_inscripcion_id as string,
    movimientoId: f.comp_movimiento_id as string,
    numero: String(f.comp_numero),
    emitidoEn: iso(f.comp_emitido_en),
    nombreInscripto: f.comp_nombre_inscripto as string,
    cursoTitulo: f.comp_curso_titulo as string,
    monto: String(f.comp_monto),
    medioPago: f.comp_medio_pago as string,
  };
}

function inscripcion(f: FilaInscripcion): InscripcionEntidad {
  return {
    id: f.id,
    convocatoriaId: f.convocatoria_id,
    contenidoId: f.contenido_id,
    cursoTitulo: f.curso_titulo,
    tipoInscripto: f.tipo_inscripto,
    profesionalId: f.profesional_id,
    nombreCompleto: f.nombre_completo,
    email: f.email,
    telefono: f.telefono,
    estado: f.estado,
    movimientoId: f.movimiento_id,
    registradaPor: f.registrada_por,
    registradaEn: iso(f.created_at),
    canceladaEn: isoNulo(f.cancelada_en),
    motivoCancelacion: f.motivo_cancelacion,
    costo: textoNulo(f.costo),
    comprobante: comprobante(f),
  };
}

const SELECT_INSCRIPCION = `
  select
    i.id, i.convocatoria_id, v.contenido_id, i.curso_titulo, i.tipo_inscripto,
    i.profesional_id, i.nombre_completo, i.email, i.telefono, i.estado,
    i.movimiento_id, i.registrada_por, i.created_at, i.cancelada_en,
    i.motivo_cancelacion, v.costo,
    c.id as comp_id, c.inscripcion_id as comp_inscripcion_id,
    c.movimiento_id as comp_movimiento_id, c.numero as comp_numero,
    c.emitido_en as comp_emitido_en, c.nombre_inscripto as comp_nombre_inscripto,
    c.curso_titulo as comp_curso_titulo, c.monto as comp_monto,
    c.medio_pago as comp_medio_pago
  from inscripciones i
  join convocatorias v
    on v.tenant_id = i.tenant_id and v.id = i.convocatoria_id
  left join comprobantes_internos c
    on c.tenant_id = i.tenant_id and c.inscripcion_id = i.id
`;

@Injectable()
export class ConvocatoriasRepository {
  async buscarContenido(
    trx: Trx,
    tenantId: string,
    contenidoId: string,
  ): Promise<ContenidoCurso | null> {
    const filas = await trx.query<FilaContenido>(
      `select id, tipo, titulo, publicado from contenidos
       where tenant_id = $1 and id = $2 and eliminado_en is null`,
      [tenantId, contenidoId],
    );
    return filas[0] ?? null;
  }

  async insertarDisertante(
    trx: Trx,
    tenantId: string,
    e: {
      profesionalId: string | null;
      nombreCompleto: string;
      tituloProfesional: string | null;
      presentacion: string | null;
    },
  ): Promise<DisertanteEntidad> {
    const filas = await trx.query<FilaDisertante>(
      `insert into disertantes(tenant_id, profesional_id, nombre_completo, titulo_profesional, presentacion)
       values($1,$2,$3,$4,$5)
       returning id, profesional_id, nombre_completo, titulo_profesional, presentacion, created_at, updated_at`,
      [tenantId, e.profesionalId, e.nombreCompleto, e.tituloProfesional, e.presentacion],
    );
    return disertante(filas[0]);
  }

  async buscarDisertante(
    trx: Trx,
    tenantId: string,
    id: string,
    opciones: { paraActualizar?: boolean } = {},
  ): Promise<DisertanteEntidad | null> {
    const filas = await trx.query<FilaDisertante>(
      `select id, profesional_id, nombre_completo, titulo_profesional, presentacion, created_at, updated_at
       from disertantes
       where tenant_id = $1 and id = $2 and eliminado_en is null
       ${opciones.paraActualizar ? 'for update' : ''}`,
      [tenantId, id],
    );
    return filas[0] ? disertante(filas[0]) : null;
  }

  async listarDisertantes(
    trx: Trx,
    tenantId: string,
    e: { limite: number; cursor: { k: string; id: string } | null },
  ): Promise<DisertanteEntidad[]> {
    const filas = await trx.query<FilaDisertante>(
      `select id, profesional_id, nombre_completo, titulo_profesional, presentacion, created_at, updated_at
       from disertantes
       where tenant_id = $1
         and eliminado_en is null
         and ($2::text is null or (nombre_completo, id::text) > ($2, $3))
       order by nombre_completo, id
       limit $4`,
      [tenantId, e.cursor?.k ?? null, e.cursor?.id ?? null, e.limite],
    );
    return filas.map(disertante);
  }

  async actualizarDisertante(
    trx: Trx,
    tenantId: string,
    id: string,
    cambios: Partial<{
      profesionalId: string | null;
      nombreCompleto: string;
      tituloProfesional: string | null;
      presentacion: string | null;
    }>,
  ): Promise<void> {
    const columnas: Record<string, string> = {
      profesionalId: 'profesional_id',
      nombreCompleto: 'nombre_completo',
      tituloProfesional: 'titulo_profesional',
      presentacion: 'presentacion',
    };
    const partes: string[] = [];
    const params: unknown[] = [tenantId, id];
    for (const [campo, columna] of Object.entries(columnas)) {
      if (!(campo in cambios) || cambios[campo as keyof typeof cambios] === undefined) continue;
      params.push(cambios[campo as keyof typeof cambios]);
      partes.push(`${columna} = $${params.length}`);
    }
    if (!partes.length) return;
    await trx.query(
      `update disertantes set ${partes.join(', ')}
       where tenant_id = $1 and id = $2 and eliminado_en is null`,
      params,
    );
  }

  async profesionalExiste(trx: Trx, tenantId: string, profesionalId: string): Promise<boolean> {
    const filas = await trx.query<{ id: string }>(
      `select id from profesionales
       where tenant_id = $1 and id = $2 and eliminado_en is null`,
      [tenantId, profesionalId],
    );
    return filas.length > 0;
  }

  async datosProfesional(
    trx: Trx,
    tenantId: string,
    profesionalId: string,
  ): Promise<{ nombreCompleto: string; email: string | null; telefono: string | null } | null> {
    const filas = await trx.query<{
      nombre_completo: string;
      email: string | null;
      telefono: string | null;
    }>(
      `select p.nombre_completo, dp.email, dp.telefono
       from profesionales p
       left join profesionales_datos_personales dp
         on dp.tenant_id = p.tenant_id and dp.profesional_id = p.id
       where p.tenant_id = $1 and p.id = $2 and p.eliminado_en is null`,
      [tenantId, profesionalId],
    );
    const f = filas[0];
    return f
      ? { nombreCompleto: f.nombre_completo, email: f.email, telefono: f.telefono }
      : null;
  }

  async reemplazarDisertantes(
    trx: Trx,
    tenantId: string,
    contenidoId: string,
    disertanteIds: string[],
  ): Promise<void> {
    await trx.query(
      `delete from curso_disertantes where tenant_id = $1 and contenido_id = $2`,
      [tenantId, contenidoId],
    );
    for (const [orden, disertanteId] of disertanteIds.entries()) {
      await trx.query(
        `insert into curso_disertantes(tenant_id, contenido_id, disertante_id, orden)
         values($1,$2,$3,$4)`,
        [tenantId, contenidoId, disertanteId, orden],
      );
    }
  }

  async disertantesDeContenido(
    trx: Trx,
    tenantId: string,
    contenidoId: string,
  ): Promise<DisertanteAsignadoEntidad[]> {
    const filas = await trx.query<FilaDisertante & { orden: number }>(
      `select d.id, d.profesional_id, d.nombre_completo, d.titulo_profesional,
              d.presentacion, d.created_at, d.updated_at, cd.orden
       from curso_disertantes cd
       join disertantes d
         on d.tenant_id = cd.tenant_id and d.id = cd.disertante_id
       where cd.tenant_id = $1 and cd.contenido_id = $2 and d.eliminado_en is null
       order by cd.orden, d.nombre_completo, d.id`,
      [tenantId, contenidoId],
    );
    return filas.map((f) => ({ ...disertante(f), orden: Number(f.orden) }));
  }

  async upsertConvocatoria(
    trx: Trx,
    tenantId: string,
    e: {
      contenidoId: string;
      apertura: string;
      cierre: string;
      cupo: number | null;
      destinatarios: DestinatarioConvocatoria[];
      costo: string | null;
    },
  ): Promise<ConvocatoriaEntidad> {
    const filas = await trx.query<FilaConvocatoria>(
      `insert into convocatorias(tenant_id, contenido_id, apertura, cierre, cupo, destinatarios, costo)
       values($1,$2,$3,$4,$5,$6,$7)
       on conflict (tenant_id, contenido_id) do update set
         apertura = excluded.apertura,
         cierre = excluded.cierre,
         cupo = excluded.cupo,
         destinatarios = excluded.destinatarios,
         costo = excluded.costo
       returning id, contenido_id, apertura, cierre, cupo, destinatarios, costo, created_at, updated_at`,
      [tenantId, e.contenidoId, e.apertura, e.cierre, e.cupo, e.destinatarios, e.costo],
    );
    return convocatoria(filas[0]);
  }

  async buscarConvocatoria(
    trx: Trx,
    tenantId: string,
    contenidoId: string,
    opciones: { paraActualizar?: boolean } = {},
  ): Promise<ConvocatoriaEntidad | null> {
    const filas = await trx.query<FilaConvocatoria>(
      `select id, contenido_id, apertura, cierre, cupo, destinatarios, costo, created_at, updated_at
       from convocatorias
       where tenant_id = $1 and contenido_id = $2
       ${opciones.paraActualizar ? 'for update' : ''}`,
      [tenantId, contenidoId],
    );
    return filas[0] ? convocatoria(filas[0]) : null;
  }

  /**
   * Serializa las inscripciones de una convocatoria sin exigir UPDATE sobre la
   * fila (los profesionales también se autoinscriben). La clave deriva del
   * tenant y la convocatoria ya resueltos en servidor; una colisión solo causa
   * espera extra, nunca una regla incorrecta.
   */
  async bloquearConvocatoria(trx: Trx, tenantId: string, convocatoriaId: string): Promise<void> {
    await trx.query('select pg_advisory_xact_lock(hashtext($1))', [
      `${tenantId}:${convocatoriaId}`,
    ]);
  }

  async contarInscripcionesActivas(
    trx: Trx,
    tenantId: string,
    convocatoriaId: string,
  ): Promise<number> {
    const filas = await trx.query<{ total: unknown }>(
      `select count(*) as total from inscripciones
       where tenant_id = $1 and convocatoria_id = $2 and estado <> 'cancelada'`,
      [tenantId, convocatoriaId],
    );
    return Number(filas[0]?.total ?? 0);
  }

  async insertarInscripcion(
    trx: Trx,
    tenantId: string,
    e: {
      convocatoriaId: string;
      cursoTitulo: string;
      tipoInscripto: TipoInscripto;
      profesionalId: string | null;
      nombreCompleto: string;
      email: string | null;
      telefono: string | null;
      registradaPor: string;
    },
  ): Promise<InscripcionEntidad> {
    try {
      const filas = await trx.query<{ id: string }>(
        `insert into inscripciones(
           tenant_id, convocatoria_id, curso_titulo, tipo_inscripto, profesional_id,
           nombre_completo, email, telefono, registrada_por
         ) values($1,$2,$3,$4,$5,$6,$7,$8,$9)
         returning id`,
        [
          tenantId,
          e.convocatoriaId,
          e.cursoTitulo,
          e.tipoInscripto,
          e.profesionalId,
          e.nombreCompleto,
          e.email,
          e.telefono,
          e.registradaPor,
        ],
      );
      const creada = await this.buscarInscripcion(trx, tenantId, filas[0].id);
      if (!creada) throw new ErrorDeDominio('ERROR_INTERNO');
      return creada;
    } catch (error) {
      if (esUnicidad(error)) throw new ErrorDeDominio('INSCRIPCION_EXISTENTE');
      throw error;
    }
  }

  async buscarInscripcion(
    trx: Trx,
    tenantId: string,
    id: string,
    opciones: { paraActualizar?: boolean } = {},
  ): Promise<InscripcionEntidad | null> {
    const filas = await trx.query<FilaInscripcion>(
      `${SELECT_INSCRIPCION}
       where i.tenant_id = $1 and i.id = $2
       ${opciones.paraActualizar ? 'for update of i' : ''}`,
      [tenantId, id],
    );
    return filas[0] ? inscripcion(filas[0]) : null;
  }

  async listarInscripciones(
    trx: Trx,
    tenantId: string,
    e: {
      contenidoId?: string;
      profesionalId?: string;
      estado?: EstadoInscripcion;
      limite: number;
      cursor: { k: string; id: string } | null;
    },
  ): Promise<InscripcionEntidad[]> {
    const filas = await trx.query<FilaInscripcion>(
      `${SELECT_INSCRIPCION}
       where i.tenant_id = $1
         and ($2::uuid is null or v.contenido_id = $2)
         and ($3::uuid is null or i.profesional_id = $3)
         and ($4::text is null or i.estado = $4)
         and (
           $5::timestamptz is null
           or (i.created_at, i.id::text) < ($5::timestamptz, $6)
         )
       order by i.created_at desc, i.id desc
       limit $7`,
      [
        tenantId,
        e.contenidoId ?? null,
        e.profesionalId ?? null,
        e.estado ?? null,
        e.cursor?.k ?? null,
        e.cursor?.id ?? null,
        e.limite,
      ],
    );
    return filas.map(inscripcion);
  }

  async resumenInscripciones(
    trx: Trx,
    tenantId: string,
    convocatoriaId: string,
  ): Promise<{ registradas: number; confirmadas: number; canceladas: number }> {
    const filas = await trx.query<{ estado: EstadoInscripcion; total: unknown }>(
      `select estado, count(*) as total from inscripciones
       where tenant_id = $1 and convocatoria_id = $2
       group by estado`,
      [tenantId, convocatoriaId],
    );
    const resumen = { registradas: 0, confirmadas: 0, canceladas: 0 };
    for (const fila of filas) {
      if (fila.estado === 'registrada') resumen.registradas = Number(fila.total);
      if (fila.estado === 'confirmada') resumen.confirmadas = Number(fila.total);
      if (fila.estado === 'cancelada') resumen.canceladas = Number(fila.total);
    }
    return resumen;
  }

  async actualizarEstadoInscripcion(
    trx: Trx,
    tenantId: string,
    id: string,
    estado: EstadoInscripcion,
    motivoCancelacion: string | null,
  ): Promise<void> {
    if (estado === 'cancelada') {
      await trx.query(
        `update inscripciones
         set estado = 'cancelada', cancelada_en = now(), motivo_cancelacion = $3
         where tenant_id = $1 and id = $2`,
        [tenantId, id, motivoCancelacion],
      );
      return;
    }
    await trx.query(
      `update inscripciones
       set estado = $3, cancelada_en = null, motivo_cancelacion = null
       where tenant_id = $1 and id = $2`,
      [tenantId, id, estado],
    );
  }

  async insertarMovimientoInscripcion(
    trx: Trx,
    tenantId: string,
    e: { inscripcionId: string; monto: string; registradoPor: string },
  ): Promise<string> {
    try {
      const filas = await trx.query<{ id: string }>(
        `insert into movimientos(
           tenant_id, tipo, concepto, monto, fecha, origen_tipo, origen_id, registrado_por
         ) values($1,'ingreso','Inscripción a curso',$2,current_date,'inscripcion_curso',$3,$4)
         returning id`,
        [tenantId, e.monto, e.inscripcionId, e.registradoPor],
      );
      return filas[0].id;
    } catch (error) {
      if (esUnicidad(error)) throw new ErrorDeDominio('COBRO_YA_REGISTRADO');
      throw error;
    }
  }

  async marcarCobroInscripcion(
    trx: Trx,
    tenantId: string,
    inscripcionId: string,
    movimientoId: string,
  ): Promise<void> {
    const filas = await trx.query<{ id: string }>(
      `update inscripciones
       set movimiento_id = $3, estado = 'confirmada'
       where tenant_id = $1 and id = $2 and movimiento_id is null
       returning id`,
      [tenantId, inscripcionId, movimientoId],
    );
    if (!filas.length) throw new ErrorDeDominio('COBRO_YA_REGISTRADO');
  }

  async insertarComprobante(
    trx: Trx,
    tenantId: string,
    e: {
      inscripcionId: string;
      movimientoId: string;
      nombreInscripto: string;
      cursoTitulo: string;
      monto: string;
      medioPago: string;
    },
  ): Promise<void> {
    try {
      await trx.query(
        `insert into comprobantes_internos(
           tenant_id, inscripcion_id, movimiento_id, numero, nombre_inscripto,
           curso_titulo, monto, medio_pago
         ) values($1,$2,$3,nextval('comprobante_interno_numero_seq'),$4,$5,$6,$7)`,
        [
          tenantId,
          e.inscripcionId,
          e.movimientoId,
          e.nombreInscripto,
          e.cursoTitulo,
          e.monto,
          e.medioPago,
        ],
      );
    } catch (error) {
      if (esUnicidad(error)) throw new ErrorDeDominio('COBRO_YA_REGISTRADO');
      throw error;
    }
  }
}
