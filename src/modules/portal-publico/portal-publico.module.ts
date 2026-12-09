import { Module } from '@nestjs/common';
import { ComunModule } from '../../common/comun.module';
import { PadronPublicoController } from './controllers/padron-publico.controller';
import { PerfilesPublicosController } from './controllers/perfiles-publicos.controller';
import { PortalPublicoRepository } from './repositories/portal-publico.repository';
import { PortalPublicoService } from './services/portal-publico.service';

/**
 * Portal público (WI-P): padrón de habilitados (etapa 3) y perfil público del
 * profesional (§7 bis). Todas las lecturas pasan por funciones SECURITY DEFINER
 * del schema `app` (D20); nunca se consultan las tablas de legajo directamente.
 */
@Module({
  imports: [ComunModule],
  controllers: [PadronPublicoController, PerfilesPublicosController],
  providers: [PortalPublicoService, PortalPublicoRepository],
})
export class PortalPublicoModule {}
