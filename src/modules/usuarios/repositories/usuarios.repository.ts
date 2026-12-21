import { Injectable } from '@nestjs/common';
import { Trx } from '../../../database/db-driver';
import {
  EstadoValidacion,
  UsuarioInstitucion,
  UsuarioListado,
} from '../entities/usuario-institucion.entity';

type FilaListado = {
  user_id: string;
  nombre_visible: string;
  email: string | null;
  estado: string;
  estado_validacion: string;
  roles: string[] | string | null;
};

@Injectable()
export class UsuariosRepository {
  async tenantIdPorSlug(trx: Trx, slug: string): Promise<string | null> {
    const filas = await trx.query<{ tenant_id_por_slug: string | null }>(
      'select app.tenant_id_por_slug($1)',
      [slug],
    );
    return filas[0]?.tenant_id_por_slug ?? null;
  }

  /** Alta vía función SECURITY DEFINER. Devuelve false si ya estaba registrado en el tenant. */
  async registrarUsuario(
    trx: Trx,
    e: {
      userId: string;
      authProveedor: string;
      email: string | null;
      nombreVisible: string;
      tenantId: string;
    },
  ): Promise<boolean> {
    const filas = await trx.query<{ registrar_usuario: boolean }>(
      'select app.registrar_usuario($1,$2,$3,$4,$5)',
      [e.userId, e.authProveedor, e.email, e.nombreVisible, e.tenantId],
    );
    return filas[0]?.registrar_usuario ?? false;
  }

  async buscarUsuarioInstitucion(trx: Trx, userId: string): Promise<UsuarioInstitucion | null> {
    const filas = await trx.query<{
      tenant_id: string;
      user_id: string;
      estado_validacion: EstadoValidacion;
      validado_por: string | null;
      validado_en: string | null;
      designado_por: string | null;
    }>(
      `select tenant_id, user_id, estado_validacion, validado_por, validado_en, designado_por
       from public.usuario_institucion
       where tenant_id = (select app.current_tenant_id()) and user_id = $1`,
      [userId],
    );
    const f = filas[0];
    if (!f) return null;
    return {
      tenantId: f.tenant_id,
      userId: f.user_id,
      estadoValidacion: f.estado_validacion,
      validadoPor: f.validado_por,
      validadoEn: f.validado_en,
      designadoPor: f.designado_por,
    };
  }

  async listar(
    trx: Trx,
    e: {
      estadoValidacion?: EstadoValidacion;
      limite: number;
      cursor: { k: string; id: string } | null;
    },
  ): Promise<UsuarioListado[]> {
    const filas = await trx.query<FilaListado>(
      `select u.id as user_id, u.nombre_visible, u.email, u.estado,
              ui.estado_validacion,
              coalesce((
                select array_agg(m.rol) from public.membresias m
                where m.tenant_id = ui.tenant_id and m.user_id = ui.user_id
                  and m.eliminado_en is null
              ), '{}') as roles
       from public.usuario_institucion ui
       join public.usuarios u on u.id = ui.user_id
       where ui.tenant_id = (select app.current_tenant_id())
         and ($1::text is null or ui.estado_validacion = $1)
         and (
           $2::text is null
           or (u.nombre_visible, u.id::text) > ($2, $3)
         )
       order by u.nombre_visible, u.id
       limit $4`,
      [e.estadoValidacion ?? null, e.cursor?.k ?? null, e.cursor?.id ?? null, e.limite + 1],
    );
    return filas.map((f) => ({
      userId: f.user_id,
      nombreVisible: f.nombre_visible,
      email: f.email,
      estado: f.estado as UsuarioListado['estado'],
      estadoValidacion: f.estado_validacion as EstadoValidacion,
      roles: Array.isArray(f.roles) ? f.roles : [],
    }));
  }

  async insertarValidacion(
    trx: Trx,
    e: {
      userId: string;
      resultado: 'validado' | 'rechazado';
      validadoPor: string;
      validadoPorRol: string;
      motivo: string | null;
    },
  ): Promise<void> {
    await trx.query(
      `insert into validaciones_registro_usuario(
        tenant_id, user_id, resultado, validado_por, validado_por_rol, motivo
      ) values((select app.current_tenant_id()),$1,$2,$3,$4,$5)`,
      [e.userId, e.resultado, e.validadoPor, e.validadoPorRol, e.motivo],
    );
  }

  async actualizarEstadoValidacion(
    trx: Trx,
    e: { userId: string; resultado: 'validado' | 'rechazado'; validadoPor: string },
  ): Promise<void> {
    await trx.query(
      `update public.usuario_institucion
       set estado_validacion = $2, validado_por = $3, validado_en = now()
       where tenant_id = (select app.current_tenant_id()) and user_id = $1`,
      [e.userId, e.resultado, e.validadoPor],
    );
  }

  /**
   * Activa la identidad global solo mediante control plane. La función no
   * reactiva usuarios suspendidos por plataforma y exige la pertenencia
   * validada del tenant actual; app_user no puede editar usuarios.estado.
   */
  async activarUsuario(trx: Trx, userId: string): Promise<void> {
    await trx.query('select app.activar_usuario_validado($1)', [userId]);
  }

  async nivelesRoles(trx: Trx): Promise<{ codigo: string; nivel: number; ambito: string }[]> {
    return trx.query<{ codigo: string; nivel: number; ambito: string }>(
      'select codigo, nivel, ambito from public.roles',
    );
  }

  async membresiaVigente(trx: Trx, userId: string, rol: string): Promise<{ id: string } | null> {
    const filas = await trx.query<{ id: string }>(
      `select id from public.membresias
       where tenant_id = (select app.current_tenant_id()) and user_id = $1 and rol = $2
         and eliminado_en is null`,
      [userId, rol],
    );
    return filas[0] ?? null;
  }

  async insertarMembresia(
    trx: Trx,
    e: { userId: string; rol: string; otorgadoPor: string },
  ): Promise<void> {
    await trx.query(
      `insert into public.membresias(tenant_id, user_id, rol, otorgado_por)
       values((select app.current_tenant_id()),$1,$2,$3)`,
      [e.userId, e.rol, e.otorgadoPor],
    );
  }

  /** Borrado lógico según el contrato de src/database/borrado-logico.ts (WI-S): UPDATE sin RETURNING, en trx con verEliminados. */
  async borrarMembresiaLogico(
    trx: Trx,
    e: { membresiaId: string; motivo: string | null; eliminadoPor: string },
  ): Promise<void> {
    await trx.query(
      `update public.membresias
       set eliminado_en = now(), eliminado_por = $2, motivo_eliminacion = $3
       where id = $1`,
      [e.membresiaId, e.eliminadoPor, e.motivo],
    );
  }

  async usuarioExiste(trx: Trx, userId: string): Promise<boolean> {
    const filas = await trx.query<{ id: string }>('select id from public.usuarios where id = $1', [
      userId,
    ]);
    return filas.length > 0;
  }

  /** Alta de la pertenencia cuando la designación la crea directamente validada. */
  async insertarUsuarioInstitucionDesignado(
    trx: Trx,
    e: { userId: string; designadoPor: string },
  ): Promise<void> {
    await trx.query(
      `insert into public.usuario_institucion(tenant_id, user_id, estado_validacion, validado_por, validado_en, designado_por)
       values((select app.current_tenant_id()),$1,'validado',$2,now(),$2)
       on conflict (tenant_id, user_id) do update
         set estado_validacion = 'validado', validado_por = excluded.validado_por,
             validado_en = now(), designado_por = excluded.designado_por`,
      [e.userId, e.designadoPor],
    );
  }
}
