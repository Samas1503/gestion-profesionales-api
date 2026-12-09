import { Inject, Injectable } from '@nestjs/common';
import { AUTH_DRIVER, AuthDriver } from '../drivers/auth-driver';
import { DevAuthDriver, DURACION_TOKEN_DEV_SEGUNDOS } from '../drivers/dev-auth.driver';
import { USUARIOS_DEV, ClaveUsuarioDev } from '../drivers/usuarios-dev';
import { ErrorDeDominio } from '../../../common/errors/error-de-dominio';
import { AuditoriaService } from '../../auditoria/auditoria.service';
import { SesionDevDto } from '../dto/sesion-dev.dto';
import { registrarEventoAuthSiExiste } from './eventos-auth-auditoria';

@Injectable()
export class DevSesionService {
  constructor(
    @Inject(AUTH_DRIVER) private readonly driver: AuthDriver,
    private readonly auditoria: AuditoriaService,
  ) {}

  /** Firma un token dev para una clave de `USUARIOS_DEV`. Clave desconocida: 401 uniforme. */
  async iniciarSesion(usuario: string): Promise<SesionDevDto> {
    if (!driverEsDev(this.driver)) throw new ErrorDeDominio('NO_ENCONTRADO');
    if (!Object.prototype.hasOwnProperty.call(USUARIOS_DEV, usuario)) {
      await registrarEventoAuthSiExiste(this.auditoria, 'auth.login_fallido');
      throw new ErrorDeDominio('NO_AUTENTICADO');
    }
    const userId = USUARIOS_DEV[usuario as ClaveUsuarioDev];
    const accessToken = this.driver.firmar(userId);
    await registrarEventoAuthSiExiste(this.auditoria, 'auth.login');
    return {
      accessToken,
      expiraEn: new Date(Date.now() + DURACION_TOKEN_DEV_SEGUNDOS * 1000).toISOString(),
    };
  }
}

function driverEsDev(driver: AuthDriver): driver is DevAuthDriver {
  return driver.nombre === 'dev';
}
