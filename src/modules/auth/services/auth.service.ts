import { Injectable } from '@nestjs/common';
import { Sesion } from '../../../common/contexto/contexto-request';
import { PermisosService } from '../../permisos/permisos.service';
import { AuditoriaService } from '../../auditoria/auditoria.service';
import { SesionDto } from '../dto/sesion.dto';
import { registrarEventoAuthSiExiste } from './eventos-auth-auditoria';

@Injectable()
export class AuthService {
  constructor(
    private readonly permisos: PermisosService,
    private readonly auditoria: AuditoriaService,
  ) {}

  /** Devuelve la sesión ya resuelta por el guard, con los permisos efectivos de sus roles. */
  me(sesion: Sesion): SesionDto {
    return {
      userId: sesion.userId,
      tenant: { id: sesion.tenant.id, slug: sesion.tenant.slug, nombre: sesion.tenant.nombre },
      roles: sesion.roles,
      permisos: this.permisos.permisosDe(sesion.roles),
      profesionalId: sesion.profesionalId,
    };
  }

  /**
   * El token dev no tiene estado en el servidor: cerrar sesión solo deja
   * la acción auditada (`auth.logout`). La revocación real llega con el driver supabase.
   */
  async cerrarSesion(): Promise<void> {
    await registrarEventoAuthSiExiste(this.auditoria, 'auth.logout');
  }
}
