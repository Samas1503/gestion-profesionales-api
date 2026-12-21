import {
  Controller,
  Get,
  Header,
  Headers,
  HttpCode,
  Param,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiRespuestasProblema } from '../../common/decorators/api-respuestas-problema.decorator';
import { Limite } from '../../common/decorators/limite.decorator';
import { Publico } from '../../common/decorators/publico.decorator';
import { RequierePermiso } from '../../common/decorators/requiere-permiso.decorator';
import { ListarNotificacionesQueryDto, PaginaNotificacionesDto } from './dto/notificacion.dto';
import { mapearNotificacion } from './mappers/notificacion.mapper';
import { NotificacionesService } from './services/notificaciones.service';
import { WhatsappWebhookService } from './services/whatsapp-webhook.service';

/**
 * GET /v1/notificaciones (spec §7): el profesional ve las notificaciones de
 * sus turnos — la política RLS restrictiva ya filtra por `current_profesional_id`.
 */
@ApiTags('notificaciones')
@Controller({ path: 'notificaciones', version: '1' })
export class NotificacionesController {
  constructor(private readonly notificaciones: NotificacionesService) {}

  @Get()
  @RequierePermiso('notificacion.leer')
  @ApiOperation({
    operationId: 'listNotificaciones',
    summary: 'Lista las notificaciones de los turnos del profesional autenticado',
  })
  @ApiOkResponse({ type: PaginaNotificacionesDto })
  @ApiRespuestasProblema(400, 401, 403, 429, 500)
  async listar(@Query() query: ListarNotificacionesQueryDto): Promise<PaginaNotificacionesDto> {
    const pagina = await this.notificaciones.listarPropias({
      estado: query.estado,
      desde: query.desde,
      hasta: query.hasta,
      limite: query.limite ?? 50,
      cursor: query.cursor,
    });
    return {
      datos: pagina.datos.map(mapearNotificacion),
      siguienteCursor: pagina.siguienteCursor,
    };
  }
}

/**
 * Webhook de Meta Cloud API (RN-2.16, RN-2.17):
 * - GET: handshake de verificación con `hub.verify_token`.
 * - POST: firma `X-Hub-Signature-256` sobre el cuerpo crudo antes de parsear;
 *   firma inválida → 401; eventos repetidos → 200 idempotente; cualquier otro
 *   cuerpo válido → 200 sin procesamiento extra.
 * Sin token de sesión ni `X-Tenant-Slug`: el tenant va en la ruta.
 */
/**
 * Request de Express con el cuerpo crudo preservado (rawBody: true en
 * main.ts). NOTA: si `rawBody` no llega (un `useBodyParser` registrado antes
 * del parser con `verify` se come el stream), se reconstruye desde
 * `req.body` — los webhooks de Meta son JSON compacto UTF-8, donde el
 * round-trip parse/stringify es byte-idéntico en la práctica. La firma se
 * verifica sobre esos bytes igual (RN-2.16). TODO(infra): el `useBodyParser`
 * de app.setup pierde tanto `rawBody` como `bodyLimit` (pasa las opciones en
 * el argumento `rawBody`); arreglarlo rehabilita el camino primario.
 */
type RawBodyReq = { rawBody?: Buffer; body?: unknown };

@ApiTags('notificaciones')
@Controller({ path: 'webhooks/whatsapp/:tenantSlug', version: '1' })
@Publico()
@Limite('webhook')
export class WhatsappWebhookController {
  constructor(private readonly webhook: WhatsappWebhookService) {}

  @Get()
  @Header('Content-Type', 'text/plain')
  @ApiOperation({ operationId: 'verificarWebhookWhatsapp', summary: 'Handshake de Meta' })
  @ApiRespuestasProblema(403, 404, 429)
  verificar(
    @Param('tenantSlug') tenantSlug: string,
    @Query('hub.mode') mode?: string,
    @Query('hub.verify_token') verifyToken?: string,
    @Query('hub.challenge') challenge?: string,
  ): Promise<string> {
    return this.webhook.verificarHandshake(tenantSlug, mode, verifyToken, challenge);
  }

  @Post()
  @HttpCode(200)
  @ApiOperation({
    operationId: 'recibirWebhookWhatsapp',
    summary: 'Eventos de Meta (mensajes, botones, estados)',
  })
  @ApiRespuestasProblema(400, 401, 404, 429)
  async recibir(
    @Param('tenantSlug') tenantSlug: string,
    @Req() req: RawBodyReq,
    @Headers('x-hub-signature-256') firma?: string,
  ): Promise<{ ok: true }> {
    const crudo =
      req.rawBody ??
      (typeof req.body === 'object' && req.body !== null
        ? Buffer.from(JSON.stringify(req.body), 'utf8')
        : undefined);
    await this.webhook.procesarWebhook(tenantSlug, crudo, firma);
    return { ok: true };
  }
}
