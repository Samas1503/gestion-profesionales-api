import { Injectable } from '@nestjs/common';
import { TransactionRunner } from '../../../database/transaction-runner';
import { ErrorDeDominio } from '../../../common/errors/error-de-dominio';
import { AuditoriaService } from '../../auditoria/auditoria.service';
import { registrarEventoAuthSiExiste } from './eventos-auth-auditoria';
import { hashContrasena, validarContrasenaNueva, verificarContrasena } from './contrasenas';

type CredencialFila = {
  password_hash: string | null;
  dni: string | null;
  debe_ofrecer_cambio: boolean;
};

/**
 * Cambio de contraseña y resolución de la pantalla de primer ingreso.
 * Todo corre en control plane (sin tenant): la credencial es global del
 * usuario, como la membresía.
 */
@Injectable()
export class ContrasenaService {
  constructor(
    private readonly runner: TransactionRunner,
    private readonly auditoria: AuditoriaService,
  ) {}

  private async credencialDe(userId: string): Promise<CredencialFila | undefined> {
    const filas = await this.runner.runSinTenant((trx) =>
      trx.query<CredencialFila>('select * from app.credencial_de_usuario($1)', [userId]),
    );
    return filas[0];
  }

  /**
   * Cambia la contraseña verificando la actual. Exige las reglas de la
   * contraseña nueva (largo, letra, número, especial, distinta del DNI) y
   * baja la marca de primer ingreso si todavía estaba.
   */
  async cambiar(userId: string, actual: string, nueva: string): Promise<void> {
    const cred = await this.credencialDe(userId);
    if (!cred?.password_hash) throw new ErrorDeDominio('REGLA_DE_NEGOCIO');
    const coincide = await verificarContrasena(cred.password_hash, actual);
    if (!coincide) throw new ErrorDeDominio('NO_AUTENTICADO');
    if (validarContrasenaNueva(nueva, cred.dni) !== null)
      throw new ErrorDeDominio('REGLA_DE_NEGOCIO');
    if (nueva === actual) throw new ErrorDeDominio('REGLA_DE_NEGOCIO');

    const hash = await hashContrasena(nueva);
    await this.runner.runSinTenant((trx) =>
      trx.query('select * from app.actualizar_password_acceso($1, $2)', [userId, hash]),
    );
    await registrarEventoAuthSiExiste(this.auditoria, 'auth.password_cambiada');
  }

  /**
   * «Mantener» en la pantalla de primer ingreso: la persona conserva la
   * contraseña inicial generada y la marca baja. Solo vale con la marca
   * puesta; sin ella la pantalla no corresponde.
   */
  async mantenerInicial(userId: string): Promise<void> {
    const cred = await this.credencialDe(userId);
    if (!cred?.debe_ofrecer_cambio) throw new ErrorDeDominio('REGLA_DE_NEGOCIO');
    await this.runner.runSinTenant((trx) =>
      trx.query('select * from app.mantener_password_inicial($1)', [userId]),
    );
    await registrarEventoAuthSiExiste(this.auditoria, 'auth.password_inicial_mantenida');
  }
}
