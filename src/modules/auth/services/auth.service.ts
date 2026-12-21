import { Injectable } from '@nestjs/common';
import { Sesion } from '../../../common/contexto/contexto-request';
import { PermisosService } from '../../permisos/permisos.service';
import { AuditoriaService } from '../../auditoria/auditoria.service';
import { SesionDto } from '../dto/sesion.dto';
import { TransactionRunner } from '../../../database/transaction-runner';
import { registrarEventoAuthSiExiste } from './eventos-auth-auditoria';

@Injectable()
export class AuthService {
  constructor(
    private readonly permisos: PermisosService,
    private readonly auditoria: AuditoriaService,
    private readonly runner: TransactionRunner,
  ) {}

  /**
   * Devuelve la sesión ya resuelta por el guard, con los permisos efectivos de
   * sus roles. `debeOfrecerCambio` sale del control plane: el frontend lo usa
   * para volver a ofrecer la pantalla de primer ingreso si se cerró sin
   * resolver. Cuentas sin contraseña propia (dev, futuro Google): false.
   */
  async me(sesion: Sesion): Promise<SesionDto> {
    const filas = await this.runner.runSinTenant((trx) =>
      trx.query<{ debe_ofrecer_cambio: boolean }>('select * from app.acceso_de_usuario($1)', [
        sesion.userId,
      ]),
    );
    return {
      userId: sesion.userId,
      tenant: { id: sesion.tenant.id, slug: sesion.tenant.slug, nombre: sesion.tenant.nombre },
      roles: sesion.roles,
      permisos: this.permisos.permisosDe(sesion.roles),
      profesionalId: sesion.profesionalId,
      debeOfrecerCambio: filas[0]?.debe_ofrecer_cambio ?? false,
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
