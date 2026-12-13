import { Inject, Injectable } from '@nestjs/common';
import { timingSafeEqual } from 'node:crypto';
import { ConfiguracionService } from '../../../config/configuracion.service';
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
    private readonly configuracion: ConfiguracionService,
  ) {}

  /**
   * Sandbox desplegado: con DEV_LOGIN_CLAVE configurada el login exige la
   * clave compartida en el cuerpo, en comparación de tiempo constante. Sin la
   * variable (desarrollo local y tests) el comportamiento no cambia. La falla
   * es el mismo 401 uniforme que un usuario desconocido: no revela ni la
   * existencia de la clave ni cuál parte falló.
   */
  private verificarClaveCompartida(clave: string | undefined): boolean {
    const esperada = this.configuracion.obtener().devLoginClave;
    if (!esperada) return true;
    if (!clave || clave.length !== esperada.length) return false;
    return timingSafeEqual(Buffer.from(clave, 'utf8'), Buffer.from(esperada, 'utf8'));
  }

  /** Firma un token dev para una clave de `USUARIOS_DEV`. Clave desconocida: 401 uniforme. */
  async iniciarSesion(usuario: string, clave?: string): Promise<SesionDevDto> {
    if (!driverEsDev(this.driver)) throw new ErrorDeDominio('NO_ENCONTRADO');
    if (!this.verificarClaveCompartida(clave)) {
      await registrarEventoAuthSiExiste(this.auditoria, 'auth.login_fallido');
      throw new ErrorDeDominio('NO_AUTENTICADO');
    }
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
