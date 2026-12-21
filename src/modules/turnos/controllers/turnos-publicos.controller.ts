import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  Post,
  Query,
  UseFilters,
  UseInterceptors,
} from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiRespuestasProblema } from '../../../common/decorators/api-respuestas-problema.decorator';
import { Limite } from '../../../common/decorators/limite.decorator';
import { Publico } from '../../../common/decorators/publico.decorator';
import { AgendaProblemFilter } from '../errores/agenda-problem.filter';
import { IdempotenciaReservaInterceptor } from '../interceptors/idempotencia-reserva.interceptor';
import {
  DisponibilidadDto,
  DisponibilidadQueryDto,
  PaginaProfesionalesAgendaDto,
  ReservaConfirmadaDto,
  ReservaDto,
} from '../dto/turnos.dto';
import { mapearProfesionalAgenda, mapearReserva } from '../mappers/turnos.mapper';
import { TurnosService } from '../services/turnos.service';

/**
 * Fichas públicas de la agenda (HU-2.1 a HU-2.4): sin token ni X-Tenant-Slug;
 * el tenant viaja en :tenantSlug. El desconocido o inexistente responde el
 * mismo 404 uniforme; nunca se expone nada más que id + nombreCompleto y los
 * huecos libres (minimización RN-2.6).
 */
@ApiTags('turnos')
@Controller({ path: 'publico/:tenantSlug/turnos', version: '1' })
@Publico()
@Limite('publico')
@UseFilters(AgendaProblemFilter)
export class TurnosPublicosController {
  constructor(private readonly service: TurnosService) {}

  @Get('profesionales')
  @ApiOperation({ operationId: 'listProfesionalesAgenda' })
  @Header('Cache-Control', 'public, max-age=300')
  @ApiOkResponse({ type: PaginaProfesionalesAgendaDto })
  @ApiRespuestasProblema(404, 429)
  async profesionales(
    @Param('tenantSlug') tenantSlug: string,
  ): Promise<PaginaProfesionalesAgendaDto> {
    const pagina = await this.service.profesionalesPublicos({ tenantSlug });
    return {
      datos: pagina.datos.map(mapearProfesionalAgenda),
      siguienteCursor: pagina.siguienteCursor,
    };
  }

  @Get('disponibilidad')
  @ApiOperation({ operationId: 'getDisponibilidadPublica' })
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: DisponibilidadDto })
  @ApiRespuestasProblema(400, 404, 429)
  async disponibilidad(
    @Param('tenantSlug') tenantSlug: string,
    @Query() query: DisponibilidadQueryDto,
  ): Promise<DisponibilidadDto> {
    const res = await this.service.disponibilidadPublica({
      tenantSlug,
      profesionalId: query.profesionalId,
      desde: query.desde,
      hasta: query.hasta,
    });
    return { zonaHoraria: res.zonaHoraria, huecos: res.huecos };
  }

  /**
   * RN-0.26 + HU-2.4: Idempotency-Key obligatoria; la carrera por el mismo
   * hueco la decide la exclusión gist (una gana 201, la otra 409).
   */
  @Post()
  @Limite('reserva')
  @UseInterceptors(IdempotenciaReservaInterceptor)
  @ApiOperation({ operationId: 'createReservaPublica' })
  @Header('Cache-Control', 'no-store')
  @ApiCreatedResponse({ type: ReservaConfirmadaDto })
  @ApiRespuestasProblema(400, 404, 409, 422, 428, 429)
  async reservar(
    @Param('tenantSlug') tenantSlug: string,
    @Body() body: ReservaDto,
  ): Promise<ReservaConfirmadaDto> {
    const reserva = await this.service.reservar({
      tenantSlug,
      profesionalId: body.profesionalId,
      documentoTipo: body.documentoTipo,
      documentoNumero: body.documentoNumero,
      nombreCompleto: body.nombreCompleto,
      telefono: body.telefono,
      inicio: body.inicio,
      fin: body.fin,
    });
    return mapearReserva(reserva);
  }
}
