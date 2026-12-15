import { Inject, Injectable } from '@nestjs/common';
import { contextoRequest } from '../../../common/contexto/contexto-request';
import { ErrorDeDominio } from '../../../common/errors/error-de-dominio';
import { TransactionRunner } from '../../../database/transaction-runner';
import { AuditoriaService } from '../../auditoria/auditoria.service';
import { AUTH_DRIVER, AuthDriver } from '../../auth/drivers/auth-driver';
import { VinculacionGoogleRepository } from '../repositories/vinculacion-google.repository';

function normalizarEmail(email: string | null | undefined): string | null {
  const normalizado = email?.trim().toLowerCase() ?? '';
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizado) ? normalizado : null;
}

@Injectable()
export class VinculacionGoogleService {
  constructor(
    private readonly runner: TransactionRunner,
    private readonly repo: VinculacionGoogleRepository,
    private readonly auditoria: AuditoriaService,
    @Inject(AUTH_DRIVER) private readonly auth: AuthDriver,
  ) {}

  /**
   * ADR 0023: materialización explícita del primer ingreso. Toda denegación
   * externa es uniforme; el motivo técnico queda solo en auditoría del tenant.
   */
  async vincular(tenantSlug: string): Promise<{ vinculada: true }> {
    const ctx = contextoRequest.obtener();
    const identidad = ctx?.identidadAutenticada;
    const userId = ctx?.userIdAutenticado;
    if (!userId || !identidad) throw new ErrorDeDominio('NO_AUTENTICADO');

    const tenantId = await this.runner.runSinTenant((trx) =>
      this.repo.tenantIdPorSlug(trx, tenantSlug),
    );
    if (!tenantId) throw new ErrorDeDominio('NO_ENCONTRADO', 'Tenant inexistente');

    const email = normalizarEmail(identidad.email);
    const identidadValida =
      identidad.proveedorExterno?.trim().toLowerCase() === 'google' &&
      identidad.emailVerificado === true &&
      email !== null;

    if (!identidadValida) {
      await this.runner.runEnTenantId(
        tenantId,
        async (trx) => {
          await this.auditoria.registrar(trx, {
            accion: 'usuario.vincular_google',
            recursoTipo: 'usuario',
            recursoId: userId,
            detalle: { resultado: 'rechazada', motivo: 'identidad_invalida' },
          });
        },
        { userId, roles: [] },
      );
      throw new ErrorDeDominio('SIN_PERMISO');
    }

    const resultado = await this.runner.runEnTenantId(
      tenantId,
      async (trx) => {
        const completada = await this.repo.completar(trx, {
          tenantId,
          userId,
          email: email!,
          authProveedor: this.auth.nombre,
        });
        await this.auditoria.registrar(trx, {
          accion: 'usuario.vincular_google',
          recursoTipo: 'usuario',
          recursoId: userId,
          detalle: {
            resultado:
              completada.resultado === 'sin_coincidencia' ? 'rechazada' : completada.resultado,
            ...(completada.motivo ? { motivo: completada.motivo } : {}),
          },
        });
        return completada;
      },
      { userId, roles: [] },
    );

    if (resultado.resultado === 'sin_coincidencia') throw new ErrorDeDominio('SIN_PERMISO');
    return { vinculada: true };
  }
}
