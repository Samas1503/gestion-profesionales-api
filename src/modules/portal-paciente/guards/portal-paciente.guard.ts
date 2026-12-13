import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { ErrorDeDominio } from '../../../common/errors/error-de-dominio';
import { TransactionRunner } from '../../../database/transaction-runner';
import { SesionPortal } from '../entities/portal-paciente.entity';
import { PortalPacienteRepository } from '../repositories/portal-paciente.repository';
import { TokenPortalService } from '../services/token-portal.service';

type RequestConPortal = {
  headers: Record<string, string | string[] | undefined>;
  params: Record<string, string>;
  portalPaciente?: SesionPortal;
};

/**
 * Guard del token de portal (HU-2.16/2.17): exige `Authorization: Bearer
 * <token>` con firma HMAC válida, `iss` propio y `exp` vigente, y además que el
 * tenant embebido en el token coincida con el tenant resuelto por el slug de la
 * ruta. Cualquier fallo es NO_AUTENTICADO uniforme; slug inexistente es
 * NO_ENCONTRADO (no hay portal al que autenticar).
 *
 * El documento efectivo sale SOLO del token verificado: el cliente no puede
 * elegir ni filtrar documentos de terceros.
 */
@Injectable()
export class PortalPacienteGuard implements CanActivate {
  constructor(
    private readonly runner: TransactionRunner,
    private readonly repo: PortalPacienteRepository,
    private readonly tokens: TokenPortalService,
  ) {}

  async canActivate(contexto: ExecutionContext): Promise<boolean> {
    const req = contexto.switchToHttp().getRequest<RequestConPortal>();
    const slug = req.params?.tenantSlug ?? '';

    const tenantId = await this.runner.runSinTenant((trx) => this.repo.tenantIdPorSlug(trx, slug));
    if (!tenantId) throw new ErrorDeDominio('NO_ENCONTRADO');

    const autorizacion = req.headers?.authorization;
    const credencial = Array.isArray(autorizacion) ? autorizacion[0] : autorizacion;
    if (typeof credencial !== 'string' || !credencial.startsWith('Bearer ')) {
      throw new ErrorDeDominio('NO_AUTENTICADO');
    }
    let sesion: SesionPortal;
    try {
      sesion = this.tokens.verificar(credencial.slice('Bearer '.length).trim());
    } catch {
      throw new ErrorDeDominio('NO_AUTENTICADO');
    }
    if (sesion.tenantId !== tenantId) throw new ErrorDeDominio('NO_AUTENTICADO');

    req.portalPaciente = sesion;
    return true;
  }
}
