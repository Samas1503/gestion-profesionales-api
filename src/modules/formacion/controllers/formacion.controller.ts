import {
  Body,
  Controller,
  Delete,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiRespuestasProblema } from '../../../common/decorators/api-respuestas-problema.decorator';
import { RequierePermiso } from '../../../common/decorators/requiere-permiso.decorator';
import { AccionAuditoria } from '../../auditoria/accion-auditoria.decorator';
import {
  EliminarFormacionQueryDto,
  FormacionAltaDto,
  FormacionCambiosDto,
  FormacionDto,
  RevocarValidacionFormacionDto,
} from '../dto/formacion.dto';
import { mapearFormacion } from '../mappers/formacion.mapper';
import { FormacionService } from '../services/formacion.service';

@ApiTags('profesionales')
@Controller({ path: 'profesionales/:profesionalId/formacion', version: '1' })
export class FormacionController {
  constructor(private readonly service: FormacionService) {}

  @Post()
  @RequierePermiso('formacion.crear')
  @AccionAuditoria('formacion.crear')
  @ApiOperation({ operationId: 'createFormacion' })
  @Header('Cache-Control', 'no-store')
  @ApiCreatedResponse({ type: FormacionDto })
  @ApiRespuestasProblema(400, 401, 403, 404, 422, 429)
  async crear(
    @Param('profesionalId', ParseUUIDPipe) profesionalId: string,
    @Body() body: FormacionAltaDto,
  ): Promise<FormacionDto> {
    return mapearFormacion(await this.service.crear(profesionalId, body));
  }

  @Patch(':formacionId')
  @RequierePermiso('formacion.actualizar')
  @AccionAuditoria('formacion.actualizar')
  @ApiOperation({ operationId: 'updateFormacion' })
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: FormacionDto })
  @ApiRespuestasProblema(400, 401, 403, 404, 422, 429)
  async actualizar(
    @Param('profesionalId', ParseUUIDPipe) profesionalId: string,
    @Param('formacionId', ParseUUIDPipe) formacionId: string,
    @Body() body: FormacionCambiosDto,
  ): Promise<FormacionDto> {
    return mapearFormacion(await this.service.actualizar(profesionalId, formacionId, body));
  }

  @Post(':formacionId/validar')
  @HttpCode(200)
  @RequierePermiso('formacion.validar')
  @AccionAuditoria('formacion.validar')
  @ApiOperation({ operationId: 'validarFormacion' })
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: FormacionDto })
  @ApiRespuestasProblema(400, 401, 403, 404, 422, 429)
  async validar(
    @Param('profesionalId', ParseUUIDPipe) profesionalId: string,
    @Param('formacionId', ParseUUIDPipe) formacionId: string,
  ): Promise<FormacionDto> {
    return mapearFormacion(await this.service.validar(profesionalId, formacionId));
  }

  @Post(':formacionId/revocar-validacion')
  @HttpCode(200)
  @RequierePermiso('formacion.validar')
  @AccionAuditoria('formacion.revocar_validacion')
  @ApiOperation({ operationId: 'revocarValidacionFormacion' })
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: FormacionDto })
  @ApiRespuestasProblema(400, 401, 403, 404, 429)
  async revocarValidacion(
    @Param('profesionalId', ParseUUIDPipe) profesionalId: string,
    @Param('formacionId', ParseUUIDPipe) formacionId: string,
    @Body() body: RevocarValidacionFormacionDto,
  ): Promise<FormacionDto> {
    return mapearFormacion(
      await this.service.revocarValidacion(profesionalId, formacionId, body.motivo),
    );
  }

  @Delete(':formacionId')
  @HttpCode(204)
  @RequierePermiso('formacion.eliminar')
  @AccionAuditoria('formacion.eliminar')
  @ApiOperation({ operationId: 'deleteFormacion' })
  @Header('Cache-Control', 'no-store')
  @ApiRespuestasProblema(400, 401, 403, 404, 429)
  async eliminar(
    @Param('profesionalId', ParseUUIDPipe) profesionalId: string,
    @Param('formacionId', ParseUUIDPipe) formacionId: string,
    @Query() query: EliminarFormacionQueryDto,
  ): Promise<void> {
    await this.service.eliminar(profesionalId, formacionId, query.motivo);
  }

  @Post(':formacionId/restaurar')
  @HttpCode(200)
  @RequierePermiso('formacion.restaurar')
  @AccionAuditoria('formacion.restaurar')
  @ApiOperation({ operationId: 'restoreFormacion' })
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: FormacionDto })
  @ApiRespuestasProblema(400, 401, 403, 404, 409, 429)
  async restaurar(
    @Param('profesionalId', ParseUUIDPipe) profesionalId: string,
    @Param('formacionId', ParseUUIDPipe) formacionId: string,
  ): Promise<FormacionDto> {
    return mapearFormacion(await this.service.restaurar(profesionalId, formacionId));
  }
}
