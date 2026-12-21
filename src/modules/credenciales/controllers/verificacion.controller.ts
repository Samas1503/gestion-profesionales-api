import { Controller, Get, Header, Param } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiRespuestasProblema } from '../../../common/decorators/api-respuestas-problema.decorator';
import { Limite } from '../../../common/decorators/limite.decorator';
import { Publico } from '../../../common/decorators/publico.decorator';
import { VerificacionDto } from '../dto/verificacion.dto';
import { CredencialesService } from '../services/credenciales.service';

/**
 * Verificación pública del QR (RN-0.37: se llama directo desde el navegador).
 * La auditoría de solicitud guarda la plantilla de la ruta, nunca el token.
 */
@ApiTags('verificacion')
@Controller({ path: 'verificacion', version: '1' })
export class VerificacionController {
  constructor(private readonly service: CredencialesService) {}

  @Get(':token')
  @Publico()
  @Limite('verificacion')
  @Header('Cache-Control', 'no-store')
  @Header('X-Robots-Tag', 'noindex')
  @Header('Referrer-Policy', 'no-referrer')
  @ApiOperation({ operationId: 'verifyCredencial' })
  @ApiOkResponse({ type: VerificacionDto })
  @ApiRespuestasProblema(404, 429)
  verificar(@Param('token') token: string): Promise<VerificacionDto> {
    return this.service.verificar(token);
  }
}
