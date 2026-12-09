import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiRespuestasProblema } from '../../../common/decorators/api-respuestas-problema.decorator';
import { RequierePermiso } from '../../../common/decorators/requiere-permiso.decorator';
import { ProfesionalAltaDto, ProfesionalCambiosDto } from '../dto/profesional-entrada.dto';
import { ListProfesionalesQueryDto } from '../dto/profesional-query.dto';
import {
  LegajoPropioDto,
  PaginaProfesionalesDto,
  ProfesionalDetalleDto,
} from '../dto/profesional-respuesta.dto';
import { ProfesionalesService } from '../services/profesionales.service';

type RespuestaHttp = { setHeader: (nombre: string, valor: string) => void };

@ApiTags('profesionales')
@Controller({ path: 'profesionales', version: '1' })
export class ProfesionalesController {
  constructor(private readonly service: ProfesionalesService) {}

  @Get()
  @RequierePermiso('profesional.leer')
  @ApiOperation({ operationId: 'listProfesionales' })
  @ApiOkResponse({ type: PaginaProfesionalesDto })
  @ApiRespuestasProblema(400, 401, 403, 429)
  listar(@Query() query: ListProfesionalesQueryDto): Promise<PaginaProfesionalesDto> {
    return this.service.listar({
      q: query.q,
      estadoHabilitacion: query.estadoHabilitacion,
      limite: query.limite ?? 50,
      cursor: query.cursor,
    });
  }

  @Post()
  @RequierePermiso('profesional.crear')
  @ApiOperation({ operationId: 'createProfesional' })
  @ApiCreatedResponse({ type: ProfesionalDetalleDto })
  @ApiRespuestasProblema(400, 401, 403, 409, 429)
  async crear(
    @Body() body: ProfesionalAltaDto,
    @Res({ passthrough: true }) res: RespuestaHttp,
  ): Promise<ProfesionalDetalleDto> {
    const creado = await this.service.crear(body);
    res.setHeader('Location', `/v1/profesionales/${creado.id}`);
    return creado;
  }

  // Declarada antes de ':profesionalId': 'yo' nunca se interpreta como UUID.
  @Get('yo')
  @RequierePermiso('profesional.leer')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ operationId: 'getMiLegajo' })
  @ApiOkResponse({ type: LegajoPropioDto })
  @ApiRespuestasProblema(401, 403, 429)
  obtenerPropio(): Promise<LegajoPropioDto> {
    return this.service.obtenerPropio();
  }

  @Get(':profesionalId')
  @RequierePermiso('profesional.leer')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ operationId: 'getProfesional' })
  @ApiOkResponse({ type: ProfesionalDetalleDto })
  @ApiRespuestasProblema(400, 401, 403, 404, 429)
  obtener(
    @Param('profesionalId', ParseUUIDPipe) profesionalId: string,
  ): Promise<ProfesionalDetalleDto> {
    return this.service.obtener(profesionalId);
  }

  @Patch(':profesionalId')
  @RequierePermiso('profesional.actualizar')
  @ApiOperation({ operationId: 'updateProfesional' })
  @ApiOkResponse({ type: ProfesionalDetalleDto })
  @ApiRespuestasProblema(400, 401, 403, 404, 409, 429)
  actualizar(
    @Param('profesionalId', ParseUUIDPipe) profesionalId: string,
    @Body() body: ProfesionalCambiosDto,
  ): Promise<ProfesionalDetalleDto> {
    return this.service.actualizar(profesionalId, body);
  }
}
