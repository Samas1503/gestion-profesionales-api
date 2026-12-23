import { Injectable } from '@nestjs/common';
import { Trx } from '../../../database/db-driver';
import { CredencialConLegajo, CredencialListadoEntity } from '../entities/credencial.entity';

type FilaCredencial = {
  id: string;
  profesional_id: string;
  token_verificacion: string;
  emitida_en: string | Date;
  nombre_completo: string;
  matricula: string;
  foto_url: string | null;
};

type FilaCredencialListado = {
  profesional_id: string;
  nombre_completo: string;
  matricula: string;
  foto_url: string | null;
  estado_habilitacion: CredencialListadoEntity['estadoHabilitacion'];
  token_verificacion: string | null;
  emitida_en: string | Date | null;
};

function mapearFilaListado(fila: FilaCredencialListado): CredencialListadoEntity {
  return {
    profesionalId: fila.profesional_id,
    nombreCompleto: fila.nombre_completo,
    matricula: fila.matricula,
    fotoUrl: fila.foto_url,
    estadoHabilitacion: fila.estado_habilitacion,
    tokenVerificacion: fila.token_verificacion,
    emitidaEn: fila.emitida_en === null ? null : new Date(fila.emitida_en),
  };
}

/** Columnas públicas que devuelve la función tenant-local `verificar_credencial`. */
export type FilaVerificacionCredencial = {
  nombre_completo: string;
  matricula: string;
  habilitado: boolean;
  tenant_nombre: string;
};

function mapearFila(fila: FilaCredencial): CredencialConLegajo {
  return {
    id: fila.id,
    profesionalId: fila.profesional_id,
    nombreCompleto: fila.nombre_completo,
    matricula: fila.matricula,
    fotoUrl: fila.foto_url,
    tokenVerificacion: fila.token_verificacion,
    emitidaEn: new Date(fila.emitida_en),
  };
}

/**
 * SQL plano sobre Trx (D2). Las consultas de negocio corren con el tenant
 * del contexto y RLS; los datos del legajo salen del JOIN con profesionales,
 * sin importar repositories de otros módulos.
 *
 * ADR 0020: `credenciales`, `profesionales` y `configuracion` son tablas del
 * schema tenant y van sin calificar (las resuelve el search_path de la
 * transacción). `public.ruteo_credenciales` es control plane —el índice
 * opaco hash(token) → tenant/credencial— y va calificado explícito.
 */
@Injectable()
export class CredencialesRepository {
  /** Credencial vigente (no revocada) del profesional, con los datos del legajo. */
  async buscarVigenteConLegajo(
    trx: Trx,
    profesionalId: string,
  ): Promise<CredencialConLegajo | null> {
    const filas = await trx.query<FilaCredencial>(
      `select c.id, c.profesional_id, c.token_verificacion, c.emitida_en,
              p.nombre_completo, p.matricula, p.foto_url
       from credenciales c
       join profesionales p
         on p.tenant_id = c.tenant_id and p.id = c.profesional_id
       where c.profesional_id = $1 and c.revocada_en is null`,
      [profesionalId],
    );
    return filas[0] ? mapearFila(filas[0]) : null;
  }

  /**
   * Galería interna: una fila por profesional vigente del padrón operativo,
   * con o sin credencial vigente. El LEFT JOIN trae como mucho una credencial
   * porque `credenciales_vigente_unica` es única por tenant/profesional.
   *
   * La búsqueda replica el criterio del listado de profesionales (prefijo en
   * minúsculas, sin unaccent) y lo extiende a las columnas nombre/apellido del
   * legajo, que son las que el contrato de la galería nombra explícitamente.
   * La paginación es exactamente la misma: cursor (nombre_completo, id) y
   * orden `nombre_completo, id`, leyendo limite + 1 en el service.
   */
  async listarResumen(
    trx: Trx,
    e: {
      tenantId: string;
      q?: string;
      conCredencial?: boolean;
      cursor: { k: string; id: string } | null;
      limite: number;
    },
  ): Promise<CredencialListadoEntity[]> {
    const filas = await trx.query<FilaCredencialListado>(
      `select p.id as profesional_id, p.nombre_completo, p.matricula, p.foto_url,
              p.estado_habilitacion, c.token_verificacion, c.emitida_en
       from profesionales p
       left join credenciales c
         on c.tenant_id = p.tenant_id
        and c.profesional_id = p.id
        and c.revocada_en is null
        and c.eliminado_en is null
       where p.tenant_id = $1
         and p.eliminado_en is null
         and ($2::boolean is null or (c.id is not null) = $2)
         and (
           $3::text is null
           or left(lower(p.nombre_completo), char_length($3)) = lower($3)
           or left(lower(coalesce(p.nombre, '')), char_length($3)) = lower($3)
           or left(lower(coalesce(p.apellido, '')), char_length($3)) = lower($3)
           or left(lower(p.matricula), char_length($3)) = lower($3)
         )
         and (
           $4::text is null
           or p.nombre_completo > $4
           or (p.nombre_completo = $4 and p.id > $5::uuid)
         )
       order by p.nombre_completo, p.id
       limit $6`,
      [
        e.tenantId,
        e.conCredencial ?? null,
        e.q ?? null,
        e.cursor?.k ?? null,
        e.cursor?.id ?? null,
        e.limite + 1,
      ],
    );
    return filas.map(mapearFilaListado);
  }

  async existeProfesional(trx: Trx, profesionalId: string): Promise<boolean> {
    const filas = await trx.query<{ id: string }>('select id from profesionales where id = $1', [
      profesionalId,
    ]);
    return filas.length > 0;
  }

  /** Tipos obligatorios sin documento aprobado (RN-1.18), ordenados por código. */
  async tiposObligatoriosSinAprobar(
    trx: Trx,
    tenantId: string,
    profesionalId: string,
  ): Promise<{ codigo: string; nombre: string }[]> {
    return trx.query<{ codigo: string; nombre: string }>(
      `select t.codigo, t.nombre
       from tipos_documento t
       where t.tenant_id = $1
         and t.obligatorio = true
         and t.eliminado_en is null
         and not exists (
           select 1 from documentos d
           where d.tenant_id = t.tenant_id
             and d.profesional_id = $2
             and d.tipo_documento_id = t.id
             and d.estado = 'aprobado'
             and d.eliminado_en is null
         )
       order by t.codigo`,
      [tenantId, profesionalId],
    );
  }

  /**
   * Preferencias del tenant (URL base de verificación, etc.). La
   * configuración vive en la tabla tenant `configuracion`, una sola fila
   * con `datos jsonb` (ADR 0020).
   */
  async configuracionTenant(trx: Trx, tenantId: string): Promise<Record<string, unknown>> {
    const filas = await trx.query<{ datos: Record<string, unknown> }>(
      'select datos from configuracion where tenant_id = $1',
      [tenantId],
    );
    return filas[0]?.datos ?? {};
  }

  /** Revoca la credencial vigente del profesional; devuelve su id si existía. */
  async revocarVigente(trx: Trx, profesionalId: string): Promise<string | null> {
    const filas = await trx.query<{ id: string }>(
      `update credenciales
       set revocada_en = now()
       where profesional_id = $1 and revocada_en is null
       returning id`,
      [profesionalId],
    );
    return filas[0]?.id ?? null;
  }

  /** Inserta la credencial nueva con el token opaco ya generado por el service. */
  async insertar(
    trx: Trx,
    e: { profesionalId: string; token: string },
  ): Promise<CredencialConLegajo> {
    const filas = await trx.query<FilaCredencial>(
      `insert into credenciales(tenant_id, profesional_id, token_verificacion)
       values ((select app.current_tenant_id())::uuid, $1, $2)
       returning id, profesional_id, token_verificacion, emitida_en`,
      [e.profesionalId, e.token],
    );
    const base = filas[0];
    const conLegajo = await trx.query<FilaCredencial>(
      `select c.id, c.profesional_id, c.token_verificacion, c.emitida_en,
              p.nombre_completo, p.matricula, p.foto_url
       from credenciales c
       join profesionales p
         on p.tenant_id = c.tenant_id and p.id = c.profesional_id
       where c.id = $1`,
      [base.id],
    );
    return mapearFila(conLegajo[0]);
  }

  /**
   * Índice público de ruteo (ADR 0020, control plane): registra
   * hash(token) → tenant/credencial dentro de la misma transacción tenant
   * que emite la credencial. Nunca guarda el token en claro.
   */
  async insertarRuteo(
    trx: Trx,
    e: { tokenHash: string; tenantId: string; credencialId: string },
  ): Promise<void> {
    await trx.query(
      `insert into public.ruteo_credenciales(token_hash, tenant_id, credencial_id)
       values ($1, $2, $3)`,
      [e.tokenHash, e.tenantId, e.credencialId],
    );
  }

  /**
   * Marca la entrada del índice como revocada al revocar la credencial, en
   * la misma transacción. La fila queda (no se borra): `revocado_en`
   * inhabilita el ruteo y conserva la unicidad global del hash.
   */
  async marcarRuteoRevocado(trx: Trx, credencialId: string): Promise<void> {
    await trx.query(
      `update public.ruteo_credenciales
       set revocado_en = now()
       where credencial_id = $1 and revocado_en is null`,
      [credencialId],
    );
  }

  /**
   * Lookup del índice público por hash de token (control plane, corre con
   * `runSinTenant`). Devuelve el tenant solo si la entrada existe y no está
   * revocada; inexistente y revocada son indistinguibles a propósito.
   */
  async tenantIdPorTokenHash(trx: Trx, tokenHash: string): Promise<string | null> {
    const filas = await trx.query<{ tenant_id: string }>(
      `select tenant_id from public.ruteo_credenciales
       where token_hash = $1 and revocado_en is null`,
      [tokenHash],
    );
    return filas[0]?.tenant_id ?? null;
  }

  /**
   * Verificación pública dentro del schema tenant: la función
   * `verificar_credencial` (SECURITY DEFINER del template tenant, llamada
   * sin calificar) devuelve las mismas columnas públicas minimizadas de
   * siempre; cero filas si la credencial está revocada/eliminada o el
   * legajo no está visible.
   */
  async verificarPorToken(trx: Trx, token: string): Promise<FilaVerificacionCredencial | null> {
    const filas = await trx.query<FilaVerificacionCredencial>(
      'select * from verificar_credencial($1)',
      [token],
    );
    return filas[0] ?? null;
  }
}
