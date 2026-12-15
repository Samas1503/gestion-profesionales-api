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
  ProfesionalExportacionEntity,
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
       from profesionales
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
        `insert into profesionales (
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
       from profesionales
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
        `update profesionales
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
      `insert into profesionales_datos_personales (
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
       from profesionales_datos_personales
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
       from tipos_documento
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
      estado: 'presentado' | 'aprobado' | 'observado' | 'rechazado';
      anio: number | null;
    }>(
      `select tipo_documento_id, estado, anio
       from documentos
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
       from documentos
       where tenant_id = $1 and profesional_id = $2
         and estado in ('presentado', 'aprobado', 'observado')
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
      estado_validacion: 'pendiente' | 'validada';
      validada_en: unknown;
    }>(
      `select f.id, f.tipo, f.titulo, f.institucion, f.fecha, f.anio, f.horas, f.detalle,
              f.documento_id, f.estado_validacion, f.validada_en,
              (
                f.documento_id is not null
                and exists (
                  select 1 from documentos d
                  where d.tenant_id = f.tenant_id
                    and d.profesional_id = f.profesional_id
                    and d.id = f.documento_id
                    and d.estado in ('presentado', 'aprobado', 'observado')
                    and d.eliminado_en is null
                )
              ) as tiene_respaldo
       from formaciones f
       where f.tenant_id = $1 and f.profesional_id = $2 and f.eliminado_en is null
       order by case f.tipo when 'especializacion' then 0 when 'diploma' then 1 when 'curso' then 2 else 3 end,
                f.fecha desc nulls last, f.titulo, f.id`,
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
      estadoValidacion: f.estado_validacion,
      validadaEn:
        f.validada_en === null
          ? null
          : f.validada_en instanceof Date
            ? f.validada_en.toISOString()
            : new Date(String(f.validada_en)).toISOString(),
    }));
  }

  /** Zona horaria configurada del tenant en control plane, para nombrar exportaciones. */
  async zonaHorariaTenant(trx: Trx, tenantId: string): Promise<string> {
    const filas = await trx.query<{ zona_horaria: string }>(
      'select zona_horaria from public.tenants where id = $1',
      [tenantId],
    );
    return filas[0]?.zona_horaria ?? 'UTC';
  }

  /**
   * Exportación operativa (RN-1.24): una fila por legajo vigente. El SQL no
   * decide qué columnas personales se publican; las trae y el service las
   * descarta si el actor no tiene datos_personales.leer.
   */
  async listarParaExportacion(
    trx: Trx,
    tenantId: string,
    estadoHabilitacion: EstadoHabilitacion | undefined,
    limite: number,
  ): Promise<ProfesionalExportacionEntity[]> {
    const filas = await trx.query<{
      id: string;
      nombre_completo: string;
      nombre: string | null;
      apellido: string | null;
      matricula: string;
      estado_habilitacion: EstadoHabilitacion;
      fecha_alta_matricula: unknown;
      obligatorios_sin_aprobar: string | number;
      credencial_vigente: boolean;
      dni: string | null;
      fecha_nacimiento: unknown;
      telefono: string | null;
      email: string | null;
      domicilio: string | null;
    }>(
      `with obligatorios as (
         select t.id
         from tipos_documento t
         where t.tenant_id = $1 and t.obligatorio and t.eliminado_en is null
       ), aprobados as (
         select d.profesional_id, count(distinct d.tipo_documento_id) as cantidad
         from documentos d
         join obligatorios o on o.id = d.tipo_documento_id
         where d.tenant_id = $1 and d.estado = 'aprobado' and d.eliminado_en is null
         group by d.profesional_id
       ), total_obligatorios as (
         select count(*) as cantidad from obligatorios
       )
       select p.id, p.nombre_completo, p.nombre, p.apellido, p.matricula,
              p.estado_habilitacion, p.fecha_alta_matricula,
              ((select cantidad from total_obligatorios) - coalesce(a.cantidad, 0)) as obligatorios_sin_aprobar,
              exists(
                select 1 from credenciales c
                where c.tenant_id = p.tenant_id and c.profesional_id = p.id and c.revocada_en is null
              ) as credencial_vigente,
              dp.dni, dp.fecha_nacimiento, dp.telefono, dp.email, dp.domicilio
       from profesionales p
       left join aprobados a on a.profesional_id = p.id
       left join profesionales_datos_personales dp
         on dp.tenant_id = p.tenant_id and dp.profesional_id = p.id
       where p.tenant_id = $1
         and p.eliminado_en is null
         and ($2::text is null or p.estado_habilitacion = $2)
       order by case when p.apellido is null then 1 else 0 end,
                lower(p.apellido) asc nulls last,
                lower(p.nombre) asc nulls last,
                case when p.apellido is null then lower(p.nombre_completo) end,
                p.matricula
       limit $3`,
      [tenantId, estadoHabilitacion ?? null, limite],
    );
    return filas.map((f) => ({
      id: f.id,
      nombreCompleto: f.nombre_completo,
      nombre: f.nombre,
      apellido: f.apellido,
      matricula: f.matricula,
      estadoHabilitacion: f.estado_habilitacion,
      fechaAltaMatricula: fecha(f.fecha_alta_matricula),
      obligatoriosSinAprobar: Number(f.obligatorios_sin_aprobar),
      credencialVigente: Boolean(f.credencial_vigente),
      datosPersonales:
        f.dni === null &&
        f.fecha_nacimiento === null &&
        f.telefono === null &&
        f.email === null &&
        f.domicilio === null
          ? null
          : {
              dni: f.dni,
              fechaNacimiento: fecha(f.fecha_nacimiento),
              telefono: f.telefono,
              email: f.email,
              domicilio: f.domicilio,
            },
    }));
  }

  async precargaCuentaPorProfesional(
    trx: Trx,
    tenantId: string,
    profesionalId: string,
  ): Promise<{
    id: string;
    estado: 'pendiente' | 'vinculada' | 'bloqueada';
    email: string | null;
  } | null> {
    const filas = await trx.query<{
      id: string;
      estado: 'pendiente' | 'vinculada' | 'bloqueada';
      email: string | null;
    }>(
      `select id, estado, email
       from precargas_cuenta_profesional
       where tenant_id = $1 and profesional_id = $2`,
      [tenantId, profesionalId],
    );
    return filas[0] ?? null;
  }

  async insertarPrecargaCuenta(
    trx: Trx,
    tenantId: string,
    profesionalId: string,
    email: string | null,
  ): Promise<void> {
    await trx.query(
      `insert into precargas_cuenta_profesional(tenant_id, profesional_id, email, estado)
       values ($1,$2,$3,'pendiente')
       on conflict (tenant_id, profesional_id) do nothing`,
      [tenantId, profesionalId, email],
    );
  }

  async actualizarEmailPrecargaPendiente(
    trx: Trx,
    tenantId: string,
    profesionalId: string,
    email: string | null,
  ): Promise<void> {
    await trx.query(
      `update precargas_cuenta_profesional
       set email = $3
       where tenant_id = $1 and profesional_id = $2 and estado = 'pendiente'`,
      [tenantId, profesionalId, email],
    );
  }

  async credencialVigente(
    trx: Trx,
    tenantId: string,
    profesionalId: string,
  ): Promise<CredencialResumenEntity | null> {
    const filas = await trx.query<{ id: string; emitida_en: unknown }>(
      `select id, emitida_en
       from credenciales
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
