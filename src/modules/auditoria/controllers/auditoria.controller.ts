import { Controller, Get, Query } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequierePermiso } from '../../../common/decorators/requiere-permiso.decorator';
import { ApiRespuestasProblema } from '../../../common/decorators/api-respuestas-problema.decorator';
import { TransactionRunner } from '../../../database/transaction-runner';
import { CursorService } from '../../../common/pagination/cursor.service';
import { AuditoriaRepository, FilaAuditoria } from '../auditoria.repository';
import { AuditoriaQueryDto } from './auditoria-query.dto';
import { AuditoriaItemDto, PaginaAuditoriaDto } from './auditoria-item.dto';

function isoConOffset(valor: unknown): string {
  if (valor instanceof Date) return valor.toISOString();
  const texto = String(valor);
  // PGlite devuelve timestamptz como texto; se normaliza a ISO 8601 con offset.
  const fecha = new Date(texto);
  return Number.isNaN(fecha.getTime()) ? texto : fecha.toISOString();
}

function aItem(fila: FilaAuditoria): AuditoriaItemDto {
  return {
    id: fila.id,
    ocurridoEn: isoConOffset(fila.ocurrido_en),
    origen: fila.origen,
    accion: fila.accion,
    recursoTipo: fila.recurso_tipo,
    recursoId: fila.recurso_id,
    actorUserId: fila.actor_user_id,
    actorRoles: fila.actor_roles ?? [],
    requestId: fila.request_id,
    metodo: fila.metodo,
    ruta: fila.ruta,
    status: fila.status,
    resultado: fila.resultado,
    ip: fila.ip,
    userAgent: fila.user_agent,
    diff: fila.diff,
  };
}

@ApiTags('auditoria')
@Controller({ path: 'auditoria', version: '1' })
export class AuditoriaController {
  constructor(
    private readonly repo: AuditoriaRepository,
    private readonly runner: TransactionRunner,
    private readonly cursor: CursorService,
  ) {}

  @Get()
  @RequierePermiso('auditoria.leer')
  @ApiOperation({
    operationId: 'listAuditoria',
    summary: 'Lee la auditoría del tenant con filtros y cursor',
  })
  @ApiOkResponse({ type: PaginaAuditoriaDto })
  @ApiRespuestasProblema(400, 401, 403, 429, 500)
  async listar(@Query() query: AuditoriaQueryDto): Promise<PaginaAuditoriaDto> {
    const limite = query.limite ?? 50;
    const cursorDecodificado = query.cursor ? this.cursor.decodificar(query.cursor) : undefined;
    const filas = await this.runner.runEnTenant((trx) =>
      this.repo.listar(trx, {
        desde: query.desde,
        hasta: query.hasta,
        userId: query.userId,
        accion: query.accion,
        recursoTipo: query.recursoTipo,
        recursoId: query.recursoId,
        resultado: query.resultado,
        ip: query.ip,
        cursor: cursorDecodificado,
        limite,
      }),
    );
    const hayMas = filas.length > limite;
    const pagina = hayMas ? filas.slice(0, limite) : filas;
    const ultima = pagina[pagina.length - 1];
    return {
      datos: pagina.map(aItem),
      siguienteCursor:
        hayMas && ultima
          ? this.cursor.codificar(isoConOffset(ultima.ocurrido_en), ultima.id)
          : null,
    };
  }
}
