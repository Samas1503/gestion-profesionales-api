import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiRespuestasProblema } from '../../../common/decorators/api-respuestas-problema.decorator';
import { RequierePermiso } from '../../../common/decorators/requiere-permiso.decorator';
import { AccionAuditoria } from '../../auditoria/accion-auditoria.decorator';
import {
  ListSolicitudesMatriculacionQueryDto,
  PaginaSolicitudesMatriculacionDto,
  SolicitudMatriculacionDto,
  SolicitudMatriculacionResolucionDto,
} from '../dto/solicitud-matriculacion.dto';
import { mapearSolicitudMatriculacion } from '../mappers/solicitud-matriculacion.mapper';
import { SolicitudesMatriculacionService } from '../services/solicitudes-matriculacion.service';

@ApiTags('solicitudes-matriculacion')
@Controller({ path: 'solicitudes-matriculacion', version: '1' })
export class SolicitudesMatriculacionController {
  constructor(private readonly service: SolicitudesMatriculacionService) {}

  @Get()
  @RequierePermiso('solicitud_matriculacion.leer')
  @AccionAuditoria('solicitud_matriculacion.leer')
  @ApiOperation({ operationId: 'listSolicitudesMatriculacion' })
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: PaginaSolicitudesMatriculacionDto })
  @ApiRespuestasProblema(400, 401, 403, 429)
  async listar(
    @Query() query: ListSolicitudesMatriculacionQueryDto,
  ): Promise<PaginaSolicitudesMatriculacionDto> {
    const pagina = await this.service.listar({
      estado: query.estado,
      limite: query.limite ?? 50,
      cursor: query.cursor,
    });
    return {
      datos: pagina.datos.map(mapearSolicitudMatriculacion),
      siguienteCursor: pagina.siguienteCursor,
    };
  }

  @Get(':solicitudId')
  @RequierePermiso('solicitud_matriculacion.leer')
  @AccionAuditoria('solicitud_matriculacion.leer')
  @ApiOperation({ operationId: 'getSolicitudMatriculacion' })
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: SolicitudMatriculacionDto })
  @ApiRespuestasProblema(400, 401, 403, 404, 429)
  async obtener(
    @Param('solicitudId', ParseUUIDPipe) solicitudId: string,
  ): Promise<SolicitudMatriculacionDto> {
    return mapearSolicitudMatriculacion(await this.service.obtener(solicitudId));
  }

  @Post(':solicitudId/resolver')
  @HttpCode(200)
  @RequierePermiso('solicitud_matriculacion.resolver')
  @AccionAuditoria('solicitud_matriculacion.resolver')
  @ApiOperation({ operationId: 'resolverSolicitudMatriculacion' })
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: SolicitudMatriculacionDto })
  @ApiRespuestasProblema(400, 401, 403, 404, 409, 429)
  async resolver(
    @Param('solicitudId', ParseUUIDPipe) solicitudId: string,
    @Body() body: SolicitudMatriculacionResolucionDto,
  ): Promise<SolicitudMatriculacionDto> {
    return mapearSolicitudMatriculacion(await this.service.resolver(solicitudId, body));
  }
}
