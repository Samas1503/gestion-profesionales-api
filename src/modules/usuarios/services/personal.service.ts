import { Injectable } from '@nestjs/common';
import { TransactionRunner } from '../../../database/transaction-runner';
import { contextoRequest } from '../../../common/contexto/contexto-request';
import { ErrorDeDominio } from '../../../common/errors/error-de-dominio';
import { AuditoriaService } from '../../auditoria/auditoria.service';
import { UsuariosRepository } from '../repositories/usuarios.repository';

@Injectable()
export class PersonalService {
  constructor(
    private readonly runner: TransactionRunner,
    private readonly repo: UsuariosRepository,
    private readonly auditoria: AuditoriaService,
  ) {}

  /** Designación directa de personal administrativo (secretaria o tesoreria) por administrador_institucion. */
  async designar(e: { userId: string; rol: 'secretaria' | 'tesoreria' }): Promise<void> {
    const sesion = contextoRequest.requerirSesion();
    await this.runner.runEnTenant(async (trx) => {
      if (e.userId === sesion.userId)
        throw new ErrorDeDominio('SIN_PERMISO', 'No podés designarte a vos mismo');
      if (!(await this.repo.usuarioExiste(trx, e.userId)))
        throw new ErrorDeDominio('NO_ENCONTRADO', 'Usuario inexistente');
      await this.repo.insertarUsuarioInstitucionDesignado(trx, {
        userId: e.userId,
        designadoPor: sesion.userId,
      });
      await this.repo.activarUsuario(trx, e.userId);
      if (await this.repo.membresiaVigente(trx, e.userId, e.rol))
        throw new ErrorDeDominio('CONFLICTO', 'El usuario ya tiene ese rol');
      await this.repo.insertarMembresia(trx, {
        userId: e.userId,
        rol: e.rol,
        otorgadoPor: sesion.userId,
      });
      await this.auditoria.registrar(trx, {
        accion: 'personal.designar',
        recursoTipo: 'usuario',
        recursoId: e.userId,
        detalle: { rol: e.rol },
      });
    });
  }
}
