import {
  Body,
  Controller,
  Res,
  Header,
  Param,
  ParseUUIDPipe,
  Post,
  UseInterceptors,
} from '@nestjs/common';
import { ApiCreatedResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiRespuestasProblema } from '../../../common/decorators/api-respuestas-problema.decorator';
import { Idempotente } from '../../../common/decorators/idempotente.decorator';
import { RequierePermiso } from '../../../common/decorators/requiere-permiso.decorator';
import { SesionActual } from '../../../common/decorators/sesion-actual.decorator';
import { IdempotenciaInterceptor } from '../../../common/interceptors/idempotencia.interceptor';
import { Sesion } from '../../../common/contexto/contexto-request';
import { AtencionService } from '../services/atencion.service';
import { IniciarAtencionDto } from '../dto/clinica.dto';

/** HU-4.20/RN-4.22: inicio de atención clínica desde un turno. Vive en la ruta
 * de turnos pero pertenece al núcleo clínico. Idempotency-Key obligatoria. */
@ApiTags('turnos')
@Controller({ path: 'turnos', version: '1' })
@UseInterceptors(IdempotenciaInterceptor)
export class AtencionController {
  constructor(private readonly atencion: AtencionService) {}

  @Post(':turnoId/atencion')
  @RequierePermiso('historia.escribir')
  @Idempotente({ requerida: true })
  @ApiOperation({ operationId: 'createAtencionTurno' })
  @Header('Cache-Control', 'no-store')
  @ApiCreatedResponse()
  @ApiRespuestasProblema(400, 401, 403, 404, 409, 422, 428)
  async iniciar(
    @Param('turnoId', ParseUUIDPipe) turnoId: string,
    @Body() body: IniciarAtencionDto,
    @SesionActual() sesion: Sesion,
    @Res({ passthrough: true }) res: { status: (n: number) => void },
  ) {
    const resultado = await this.atencion.iniciarAtencion(turnoId, body, sesion);
    // HU-4.18: la repetición sobre un turno con encuentro devuelve 200; la
    // creación efectiva devuelve 201. La repetición con la misma clave de
    // idempotencia devuelve la respuesta almacenada con su status original.
    if (!resultado.encuentroCreado) res.status(200);
    return resultado;
  }
}
