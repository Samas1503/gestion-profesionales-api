import { UsuarioItemDto } from '../dto/usuario-respuesta.dto';
import { UsuarioListado } from '../entities/usuario-institucion.entity';

const ROLES_CON_EMAIL = ['secretaria', 'administrador_institucion', 'presidencia'];

/** Capa 3: el email solo sale para roles autorizados. */
export function mapearUsuarioItem(
  u: UsuarioListado,
  rolesActor: readonly string[],
): UsuarioItemDto {
  const veEmail = rolesActor.some((r) => ROLES_CON_EMAIL.includes(r));
  return {
    userId: u.userId,
    nombreVisible: u.nombreVisible,
    email: veEmail ? u.email : null,
    estado: u.estado,
    estadoValidacion: u.estadoValidacion,
    roles: u.roles,
  } as UsuarioItemDto;
}
