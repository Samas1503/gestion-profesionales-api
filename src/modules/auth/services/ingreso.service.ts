import { Inject, Injectable } from '@nestjs/common';
import { AUTH_DRIVER, AuthDriver } from '../drivers/auth-driver';
import { TransactionRunner } from '../../../database/transaction-runner';
import { ErrorDeDominio } from '../../../common/errors/error-de-dominio';
import { AuditoriaService } from '../../auditoria/auditoria.service';
import { registrarEventoAuthSiExiste } from './eventos-auth-auditoria';
import { detectarIdentificador } from './identificadores';
import { verificarContrasena } from './contrasenas';
import { SesionIngresoDto } from '../dto/sesion-ingreso.dto';

type AccesoFila = {
  user_id: string;
  password_hash: string;
  estado: string;
  debe_ofrecer_cambio: boolean;
  bloqueado_hasta: Date | null;
};

/**
 * Hash argon2id de una contraseña imposible, verificado una vez al cargar el
 * módulo: igualar el costo cuando el identificador no existe para no revelar
 * por el tiempo de respuesta qué usernames hay registrados.
 */
const HASH_DUMMY =
  '$argon2id$v=19$m=65536,t=3,p=4$TmG9dV6otJvIJ+kgsR1opA$esBp3cWG5m9fMURJWU6UTkqxD9E+f/P2YDZ799XPDLs';

/**
 * Ingreso con identificador (username, DNI o correo) y contraseña propia.
 * Convive con el ingreso dev y con el futuro ingreso con Google (ADR 0023).
 *
 * El 401 es uniforme por diseño: identificador inexistente, contraseña
 * errada, cuenta bloqueada o usuario no activo devuelven lo mismo y ninguna
 * respuesta ni log revela cuál parte falló.
 */
@Injectable()
export class IngresoService {
  constructor(
    @Inject(AUTH_DRIVER) private readonly driver: AuthDriver,
    private readonly runner: TransactionRunner,
    private readonly auditoria: AuditoriaService,
  ) {}

  async ingresar(identificadorCrudo: string, contrasena: string): Promise<SesionIngresoDto> {
    if (!driverFirmaLocal(this.driver)) throw new ErrorDeDominio('NO_ENCONTRADO');
    const ident = detectarIdentificador(identificadorCrudo);
    if (!ident) {
      await registrarEventoAuthSiExiste(this.auditoria, 'auth.login_fallido');
      throw new ErrorDeDominio('NO_AUTENTICADO');
    }

    const filas = await this.runner.runSinTenant((trx) =>
      trx.query<AccesoFila>('select * from app.buscar_acceso($1, $2)', [ident.tipo, ident.valor]),
    );
    const acceso = filas[0];

    const hash = acceso?.password_hash ?? HASH_DUMMY;
    const coincide = await verificarContrasena(hash, contrasena);

    const bloqueado = acceso?.bloqueado_hasta && new Date(acceso.bloqueado_hasta) > new Date();
    const usable = acceso && acceso.estado === 'activo' && !bloqueado;

    if (!acceso || !coincide || !usable) {
      if (acceso && !coincide && !bloqueado) {
        // El fallo solo cuenta si la contraseña no coincidió: ni el bloqueo
        // vigente se extiende solo por seguir intentando, ni una cuenta
        // suspendida acumula intentos con la contraseña correcta.
        await this.runner.runSinTenant((trx) =>
          trx.query('select * from app.registrar_fallo_acceso($1)', [acceso.user_id]),
        );
      }
      await registrarEventoAuthSiExiste(this.auditoria, 'auth.login_fallido');
      throw new ErrorDeDominio('NO_AUTENTICADO');
    }

    await this.runner.runSinTenant((trx) =>
      trx.query('select * from app.registrar_exito_acceso($1)', [acceso.user_id]),
    );
    const accessToken = this.driver.firmar(acceso.user_id);
    await registrarEventoAuthSiExiste(this.auditoria, 'auth.login');
    return {
      accessToken,
      expiraEn: new Date(Date.now() + this.driver.duracionSegundos * 1000).toISOString(),
      debeOfrecerCambio: acceso.debe_ofrecer_cambio,
    };
  }
}

type DriverConFirmaLocal = AuthDriver & {
  firmar(userId: string): string;
  duracionSegundos: number;
};

/**
 * El ingreso con contraseña propia solo existe con un driver que firme
 * localmente (dev en desarrollo, propio en producción): el token que emite
 * tiene que poder verificarlo el guard con el mismo driver. Con el driver
 * supabase la contraseña pasaría a ser responsabilidad del proveedor y esta
 * ruta respondería 404.
 */
function driverFirmaLocal(driver: AuthDriver): driver is DriverConFirmaLocal {
  return (
    (driver.nombre === 'dev' || driver.nombre === 'propio') &&
    typeof (driver as Partial<DriverConFirmaLocal>).firmar === 'function'
  );
}
