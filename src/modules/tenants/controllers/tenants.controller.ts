import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation } from '@nestjs/swagger';
import { TenantsService } from '../services/tenants.service';
import { TenantDto } from '../dto/tenant.dto';
import { RequierePermiso } from '../../../common/decorators/requiere-permiso.decorator';
import { ApiRespuestasProblema } from '../../../common/decorators/api-respuestas-problema.decorator';

@Controller({ path: 'tenants', version: '1' })
export class TenantsController {
  constructor(private readonly service: TenantsService) {}

  @Get('actual')
  @RequierePermiso('tenant.leer')
  @ApiOperation({ operationId: 'getCurrentTenant', summary: 'Tenant de la sesión actual' })
  @ApiOkResponse({ type: TenantDto })
  @ApiRespuestasProblema(400, 401, 403, 429)
  actual(): Promise<TenantDto> {
    return this.service.actual();
  }
}
