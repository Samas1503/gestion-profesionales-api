import { Injectable } from '@nestjs/common';
import { Trx } from '../../../database/db-driver';
import { traducirViolacion } from '../../../database/errores-base-de-datos';
import { ErrorDeDominio } from '../../../common/errors/error-de-dominio';
import {
  CredencialResumenEntity,
  DatosPersonalesEntity,
  DocumentoParaFaltantesEntity,
  EstadoHabilitacion,
  FormacionEntity,
  ProfesionalEntity,
  ProfesionalResumenEntity,
  TipoDocumentoFaltanteEntity,
} from '../entities/profesional.entity';

type FilaProfesional = {
  id: string;
  tenant_id: string;
  user_id: string | null;
  nombre_completo: string;
  matricula: string;
  estado_habilitacion: EstadoHabilitacion;
  datos: Record<string, string | number | boolean | null> | string;
  nombre: string | null;
  apellido: string | null;
  fecha_alta_matricula: unknown;
  foto_url: string | null;
  especialidades: string[] | null;
  lugar_atencion: string | null;
  created_at: unknown;
  updated_at: unknown;
};

function fecha(valor: unknown): string | null {
  if (valor === null || valor === undefined || valor === '') return null;
  if (valor instanceof Date) return valor.toISOString().slice(0, 10);
  return String(valor).slice(0, 10);
}

function fechaHora(valor: unknown): string {
  if (valor instanceof Date) return valor.toISOString();
  const texto = String(valor);
  const convertida = new Date(texto);
  return Number.isNaN(convertida.getTime()) ? texto : convertida.toISOString();
}

function jsonPlano(
  valor: FilaProfesional['datos'],
): Record<string, string | number | boolean | null> {
  if (typeof valor === 'string') {
    try {
      return JSON.parse(valor) as Record<string, string | number | boolean | null>;
    } catch {
      return {};
    }
  }
  return valor ?? {};
}

function entidad(f: FilaProfesional): ProfesionalEntity {
  return {
    id: f.id,
    tenantId: f.tenant_id,
    userId: f.user_id,
    nombreCompleto: f.nombre_completo,
    matricula: f.matricula,
    estadoHabilitacion: f.estado_habilitacion,
    datos: jsonPlano(f.datos),
    nombre: f.nombre,
    apellido: f.apellido,
    fechaAltaMatricula: fecha(f.fecha_alta_matricula),
    fotoUrl: f.foto_url,
    especialidades: f.especialidades ?? [],
    lugarAtencion: f.lugar_atencion,
    creadoEn: fechaHora(f.created_at),
    actualizadoEn: fechaHora(f.updated_at),
  };
}

export type ProfesionalInsert = {
  nombreCompleto: string;
  matricula: string;
  estadoHabilitacion: EstadoHabilitacion;
  datos: Record<string, string | number | boolean | null>;
  nombre: string | null;
  apellido: string | null;
  fechaAltaMatricula: string | null;
  fotoUrl: string | null;
  especialidades: string[];
  lugarAtencion: string | null;
};

export type ProfesionalUpdate = Partial<ProfesionalInsert>;

export type DatosPersonalesUpsert = {
  dni?: string | null;
  fechaNacimiento?: string | null;
  telefono?: string | null;
  email?: string | null;
  domicilio?: string | null;
};

const MAPA_MATRICULA = {
  profesionales_matricula_vigente: 'MATRICULA_DUPLICADA',
  profesionales_tenant_id_matricula_key: 'MATRICULA_DUPLICADA',
} as const;

/**
 * PGlite entrega el error crudo dentro de la transacción y el driver lo envuelve
 * recién al hacer rollback. Acá se reconocen ambas formas y se delega en
 * traducirViolacion cuando ya viene normalizado.
 */
function traducirViolacionProfesional(error: unknown): never {
  const crudo = error as { constraint?: unknown };
  if (typeof crudo?.constraint === 'string' && crudo.constraint in MAPA_MATRICULA) {
    throw new ErrorDeDominio('MATRICULA_DUPLICADA');
  }
  traducirViolacion(error, MAPA_MATRICULA);
}

const COLUMNAS = `id, tenant_id, user_id, nombre_completo, matricula, estado_habilitacion, datos,
  nombre, apellido, fecha_alta_matricula, foto_url, especialidades, lugar_atencion,
  created_at, updated_at`;

@Injectable()
export class ProfesionalesRepository {
  async listar(
    trx: Trx,
    e: {
      tenantId: string;
      q?: string;
      estadoHabilitacion?: EstadoHabilitacion;
      cursor: { k: string; id: string } | null;
      limite: number;
    },
  ): Promise<ProfesionalResumenEntity[]> {
    const filas = await trx.query<{
      id: string;
      nombre_completo: string;
      matricula: string;
      estado_habilitacion: EstadoHabilitacion;
    }>(
      `select id, nombre_completo, matricula, estado_habilitacion
       from public.profesionales
       where tenant_id = $1
         and eliminado_en is null
         and ($2::text is null or estado_habilitacion = $2)
         and (
           $3::text is null
           or left(lower(nombre_completo), char_length($3)) = lower($3)
           or left(lower(matricula), char_length($3)) = lower($3)
         )
         and (
           $4::text is null
           or nombre_completo > $4
           or (nombre_completo = $4 and id > $5::uuid)
         )
       order by nombre_completo, id
       limit $6`,
      [
        e.tenantId,
        e.estadoHabilitacion ?? null,
        e.q ?? null,
        e.cursor?.k ?? null,
        e.cursor?.id ?? null,
        e.limite + 1,
      ],
    );
    return filas.map((f) => ({
      id: f.id,
      nombreCompleto: f.nombre_completo,
      matricula: f.matricula,
      estadoHabilitacion: f.estado_habilitacion,
    }));
  }

  async insertar(trx: Trx, tenantId: string, e: ProfesionalInsert): Promise<ProfesionalEntity> {
    try {
      const filas = await trx.query<FilaProfesional>(
        `insert into public.profesionales (
           tenant_id, nombre_completo, matricula, estado_habilitacion, datos,
           nombre, apellido, fecha_alta_matricula, foto_url, especialidades, lugar_atencion
         ) values ($1,$2,$3,$4,$5::jsonb,$6,$7,$8,$9,$10::text[],$11)
         returning ${COLUMNAS}`,
        [
          tenantId,
          e.nombreCompleto,
          e.matricula,
          e.estadoHabilitacion,
          JSON.stringify(e.datos),
          e.nombre,
          e.apellido,
          e.fechaAltaMatricula,
          e.fotoUrl,
          e.especialidades,
          e.lugarAtencion,
        ],
      );
      return entidad(filas[0]);
    } catch (error) {
      traducirViolacionProfesional(error);
    }
  }

  async obtenerPorId(trx: Trx, tenantId: string, id: string): Promise<ProfesionalEntity | null> {
    const filas = await trx.query<FilaProfesional>(
      `select ${COLUMNAS}
       from public.profesionales
       where tenant_id = $1 and id = $2 and eliminado_en is null`,
      [tenantId, id],
    );
    return filas[0] ? entidad(filas[0]) : null;
  }

  async actualizar(
    trx: Trx,
    tenantId: string,
    id: string,
    cambios: ProfesionalUpdate,
  ): Promise<void> {
    const columnas: Record<keyof ProfesionalInsert, string> = {
      nombreCompleto: 'nombre_completo',
      matricula: 'matricula',
      estadoHabilitacion: 'estado_habilitacion',
      datos: 'datos',
      nombre: 'nombre',
      apellido: 'apellido',
      fechaAltaMatricula: 'fecha_alta_matricula',
      fotoUrl: 'foto_url',
      especialidades: 'especialidades',
      lugarAtencion: 'lugar_atencion',
    };
    const partes: string[] = [];
    const params: unknown[] = [tenantId, id];
    for (const [campo, columna] of Object.entries(columnas) as [
      keyof ProfesionalInsert,
      string,
    ][]) {
      if (!(campo in cambios) || cambios[campo] === undefined) continue;
      params.push(campo === 'datos' ? JSON.stringify(cambios[campo]) : cambios[campo]);
      const cast = campo === 'datos' ? '::jsonb' : campo === 'especialidades' ? '::text[]' : '';
      partes.push(`${columna} = $${params.length}${cast}`);
    }
    if (!partes.length) return;
    try {
      await trx.query(
        `update public.profesionales
         set ${partes.join(', ')}
         where tenant_id = $1 and id = $2 and eliminado_en is null`,
        params,
      );
    } catch (error) {
      traducirViolacionProfesional(error);
    }
  }

  async upsertDatosPersonales(
    trx: Trx,
    tenantId: string,
    profesionalId: string,
    cambios: DatosPersonalesUpsert,
  ): Promise<void> {
    const columnas: Record<keyof DatosPersonalesUpsert, string> = {
      dni: 'dni',
      fechaNacimiento: 'fecha_nacimiento',
      telefono: 'telefono',
      email: 'email',
      domicilio: 'domicilio',
    };
    const presentes = (Object.keys(columnas) as (keyof DatosPersonalesUpsert)[]).filter(
      (campo) => cambios[campo] !== undefined,
    );
    const valor = (campo: keyof DatosPersonalesUpsert) => cambios[campo] ?? null;
    const accionConflicto = presentes.length
      ? `do update set ${presentes.map((campo) => `${columnas[campo]} = excluded.${columnas[campo]}`).join(', ')}`
      : 'do nothing';
    await trx.query(
      `insert into public.profesionales_datos_personales (
         tenant_id, profesional_id, dni, fecha_nacimiento, telefono, email, domicilio
       ) values ($1,$2,$3,$4,$5,$6,$7)
       on conflict (tenant_id, profesional_id) ${accionConflicto}`,
      [
        tenantId,
        profesionalId,
        valor('dni'),
        valor('fechaNacimiento'),
        valor('telefono'),
        valor('email'),
        valor('domicilio'),
      ],
    );
  }

  async obtenerDatosPersonales(
    trx: Trx,
    tenantId: string,
    profesionalId: string,
  ): Promise<DatosPersonalesEntity | null> {
    const filas = await trx.query<{
      dni: string | null;
      fecha_nacimiento: unknown;
      telefono: string | null;
      email: string | null;
      domicilio: string | null;
    }>(
      `select dni, fecha_nacimiento, telefono, email, domicilio
       from public.profesionales_datos_personales
       where tenant_id = $1 and profesional_id = $2 and eliminado_en is null`,
      [tenantId, profesionalId],
    );
    const f = filas[0];
    if (!f) return null;
    return {
      dni: f.dni,
      fechaNacimiento: fecha(f.fecha_nacimiento),
      telefono: f.telefono,
      email: f.email,
      domicilio: f.domicilio,
    };
  }

  async listarTiposObligatorios(
    trx: Trx,
    tenantId: string,
  ): Promise<TipoDocumentoFaltanteEntity[]> {
    return trx.query<TipoDocumentoFaltanteEntity & { obligatorio?: boolean }>(
      `select id, codigo, nombre
       from public.tipos_documento
       where tenant_id = $1 and obligatorio = true and eliminado_en is null
       order by codigo`,
      [tenantId],
    );
  }

  async documentosDeProfesional(
    trx: Trx,
    tenantId: string,
    profesionalId: string,
  ): Promise<DocumentoParaFaltantesEntity[]> {
    const filas = await trx.query<{
      tipo_documento_id: string;
      estado: 'presentado' | 'faltante';
      anio: number | null;
    }>(
      `select tipo_documento_id, estado, anio
       from public.documentos
       where tenant_id = $1 and profesional_id = $2 and eliminado_en is null`,
      [tenantId, profesionalId],
    );
    return filas.map((f) => ({
      tipoDocumentoId: f.tipo_documento_id,
      estado: f.estado,
      anio: f.anio === null ? null : Number(f.anio),
    }));
  }

  async contarPresentados(trx: Trx, tenantId: string, profesionalId: string): Promise<number> {
    const filas = await trx.query<{ total: number | string }>(
      `select count(*)::int as total
       from public.documentos
       where tenant_id = $1 and profesional_id = $2 and estado = 'presentado'
         and eliminado_en is null`,
      [tenantId, profesionalId],
    );
    return Number(filas[0]?.total ?? 0);
  }

  async formacionesDeProfesional(
    trx: Trx,
    tenantId: string,
    profesionalId: string,
  ): Promise<FormacionEntity[]> {
    const filas = await trx.query<{
      id: string;
      tipo: FormacionEntity['tipo'];
      titulo: string;
      institucion: string;
      fecha: unknown;
      anio: number | null;
      horas: number | null;
      detalle: string | null;
      documento_id: string | null;
      tiene_respaldo: boolean;
    }>(
      `select f.id, f.tipo, f.titulo, f.institucion, f.fecha, f.anio, f.horas, f.detalle,
              f.documento_id,
              (
                f.documento_id is not null
                and exists (
                  select 1 from public.documentos d
                  where d.tenant_id = f.tenant_id
                    and d.profesional_id = f.profesional_id
                    and d.id = f.documento_id
                    and d.estado = 'presentado'
                    and d.eliminado_en is null
                )
              ) as tiene_respaldo
       from public.formaciones f
       where f.tenant_id = $1 and f.profesional_id = $2 and f.eliminado_en is null
       order by coalesce(f.fecha, make_date(coalesce(f.anio, 1), 1, 1)) desc nulls last, f.created_at, f.id`,
      [tenantId, profesionalId],
    );
    return filas.map((f) => ({
      id: f.id,
      tipo: f.tipo,
      titulo: f.titulo,
      institucion: f.institucion,
      fecha: fecha(f.fecha),
      anio: f.anio === null ? null : Number(f.anio),
      horas: f.horas === null ? null : Number(f.horas),
      detalle: f.detalle,
      documentoId: f.documento_id,
      tieneRespaldo: Boolean(f.tiene_respaldo),
    }));
  }

  async credencialVigente(
    trx: Trx,
    tenantId: string,
    profesionalId: string,
  ): Promise<CredencialResumenEntity | null> {
    const filas = await trx.query<{ id: string; emitida_en: unknown }>(
      `select id, emitida_en
       from public.credenciales
       where tenant_id = $1 and profesional_id = $2 and revocada_en is null
         and eliminado_en is null
       order by emitida_en desc
       limit 1`,
      [tenantId, profesionalId],
    );
    const f = filas[0];
    return f ? { id: f.id, emitidaEn: fechaHora(f.emitida_en) } : null;
  }
}
