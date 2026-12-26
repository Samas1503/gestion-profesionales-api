import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiRespuestasProblema } from '../../../common/decorators/api-respuestas-problema.decorator';
import { RequierePermiso } from '../../../common/decorators/requiere-permiso.decorator';
import { PlantillasHcService } from '../services/plantillas-hc.service';
import {
  ClonarVersionDto,
  CrearPlantillaDto,
  ObligatoriedadDto,
  ReemplazarDefinicionDto,
} from '../dto/clinica.dto';

/** Administración configurable de plantillas clínicas (anexo B): versionado
 * inmutable, publicación transaccional con retiro de la predecesora y overlay
 * de obligatoriedad del tenant. */
@ApiTags('plantillas-hc')
@Controller({ path: 'plantillas-hc', version: '1' })
export class PlantillasHcController {
  constructor(private readonly plantillas: PlantillasHcService) {}

  @Get()
  @RequierePermiso('plantilla_hc.leer')
  @ApiOperation({ operationId: 'listPlantillasHc' })
  @Header('Cache-Control', 'no-store')
  @ApiRespuestasProblema(401, 403)
  listar() {
    return this.plantillas.listar();
  }

  @Post()
  @RequierePermiso('plantilla_hc.administrar')
  @ApiOperation({ operationId: 'createPlantillaHc' })
  @Header('Cache-Control', 'no-store')
  @ApiRespuestasProblema(400, 401, 403, 409)
  crear(@Body() body: CrearPlantillaDto) {
    return this.plantillas.crear(body);
  }

  /** RN-4B.27: ruta estática declarada antes de cualquier patrón dinámico.
   * Resuelve la versión vigente del tenant por especialidad solo cuando hay
   * exactamente una candidata; si no, 422 PLANTILLA_NO_VIGENTE. */
  @Get('vigente')
  @RequierePermiso('plantilla_hc.leer')
  @ApiOperation({ operationId: 'getPlantillaHcVigentePorEspecialidad' })
  @Header('Cache-Control', 'no-store')
  @ApiRespuestasProblema(400, 401, 403, 422)
  vigentePorEspecialidad(@Query('especialidad') especialidad?: string) {
    return this.plantillas.vigentePorEspecialidad(especialidad);
  }

  @Get(':plantillaId/vigente')
  @RequierePermiso('plantilla_hc.leer')
  @ApiOperation({ operationId: 'getPlantillaHcVigente' })
  @Header('Cache-Control', 'no-store')
  @ApiRespuestasProblema(401, 403, 404, 422)
  vigente(@Param('plantillaId', ParseUUIDPipe) plantillaId: string) {
    return this.plantillas.vigente(plantillaId);
  }

  @Post(':plantillaId/versiones')
  @RequierePermiso('plantilla_hc.administrar')
  @ApiOperation({ operationId: 'createPlantillaHcVersion' })
  @Header('Cache-Control', 'no-store')
  @ApiRespuestasProblema(400, 401, 403, 404, 409)
  clonar(@Param('plantillaId', ParseUUIDPipe) plantillaId: string, @Body() body: ClonarVersionDto) {
    return this.plantillas.clonarEnBorrador(plantillaId, body);
  }

  @Put(':plantillaId/obligatoriedad')
  @HttpCode(200)
  @RequierePermiso('plantilla_hc.administrar')
  @ApiOperation({ operationId: 'putPlantillaHcObligatoriedad' })
  @Header('Cache-Control', 'no-store')
  @ApiRespuestasProblema(400, 401, 403, 404, 422)
  obligatoriedad(
    @Param('plantillaId', ParseUUIDPipe) plantillaId: string,
    @Body() body: ObligatoriedadDto,
  ) {
    return this.plantillas.configurarObligatoriedad(plantillaId, body);
  }
}

@ApiTags('plantillas-hc')
@Controller({ path: 'plantillas-hc/versiones', version: '1' })
export class PlantillaHcVersionesController {
  constructor(private readonly plantillas: PlantillasHcService) {}

  @Get(':versionId/definicion')
  @RequierePermiso('plantilla_hc.leer')
  @ApiOperation({ operationId: 'getPlantillaHcVersionDefinicion' })
  @Header('Cache-Control', 'no-store')
  @ApiRespuestasProblema(401, 403, 404)
  definicion(@Param('versionId', ParseUUIDPipe) versionId: string) {
    return this.plantillas.definicion(versionId);
  }

  @Put(':versionId')
  @HttpCode(200)
  @RequierePermiso('plantilla_hc.administrar')
  @ApiOperation({ operationId: 'putPlantillaHcVersion' })
  @Header('Cache-Control', 'no-store')
  @ApiRespuestasProblema(400, 401, 403, 404, 422)
  reemplazar(
    @Param('versionId', ParseUUIDPipe) versionId: string,
    @Body() body: ReemplazarDefinicionDto,
  ) {
    return this.plantillas.reemplazarDefinicion(versionId, body);
  }

  @Put(':versionId/secciones')
  @HttpCode(200)
  @RequierePermiso('plantilla_hc.administrar')
  @ApiOperation({ operationId: 'putPlantillaHcSeccion' })
  @Header('Cache-Control', 'no-store')
  @ApiRespuestasProblema(400, 401, 403, 404, 422)
  upsertSeccion(
    @Param('versionId', ParseUUIDPipe) versionId: string,
    @Body() body: Record<string, unknown> & { seccionId?: string },
  ) {
    return this.plantillas.upsertSeccion(versionId, body);
  }

  @Delete(':versionId/secciones/:seccionId')
  @RequierePermiso('plantilla_hc.administrar')
  @ApiOperation({ operationId: 'deletePlantillaHcSeccion' })
  @Header('Cache-Control', 'no-store')
  @ApiRespuestasProblema(400, 401, 403, 404, 422)
  eliminarSeccion(
    @Param('versionId', ParseUUIDPipe) versionId: string,
    @Param('seccionId', ParseUUIDPipe) seccionId: string,
  ) {
    return this.plantillas.eliminarSeccion(versionId, seccionId);
  }

  @Put(':versionId/secciones/:seccionId/campos')
  @HttpCode(200)
  @RequierePermiso('plantilla_hc.administrar')
  @ApiOperation({ operationId: 'putPlantillaHcCampo' })
  @Header('Cache-Control', 'no-store')
  @ApiRespuestasProblema(400, 401, 403, 404, 422)
  upsertCampo(
    @Param('versionId', ParseUUIDPipe) versionId: string,
    @Param('seccionId', ParseUUIDPipe) seccionId: string,
    @Body() body: Record<string, unknown> & { campoId?: string },
  ) {
    return this.plantillas.upsertCampo(versionId, seccionId, body);
  }

  @Delete(':versionId/secciones/:seccionId/campos/:campoId')
  @RequierePermiso('plantilla_hc.administrar')
  @ApiOperation({ operationId: 'deletePlantillaHcCampo' })
  @Header('Cache-Control', 'no-store')
  @ApiRespuestasProblema(400, 401, 403, 404, 422)
  eliminarCampo(
    @Param('versionId', ParseUUIDPipe) versionId: string,
    @Param('seccionId', ParseUUIDPipe) seccionId: string,
    @Param('campoId', ParseUUIDPipe) campoId: string,
  ) {
    return this.plantillas.eliminarCampo(versionId, seccionId, campoId);
  }

  @Post(':versionId/publicar')
  @HttpCode(200)
  @RequierePermiso('plantilla_hc.publicar')
  @ApiOperation({ operationId: 'publishPlantillaHcVersion' })
  @Header('Cache-Control', 'no-store')
  @ApiRespuestasProblema(400, 401, 403, 404, 422)
  publicar(@Param('versionId', ParseUUIDPipe) versionId: string) {
    return this.plantillas.publicar(versionId);
  }

  @Post(':versionId/retirar')
  @HttpCode(200)
  @RequierePermiso('plantilla_hc.publicar')
  @ApiOperation({ operationId: 'retirePlantillaHcVersion' })
  @Header('Cache-Control', 'no-store')
  @ApiRespuestasProblema(400, 401, 403, 404, 422)
  retirar(@Param('versionId', ParseUUIDPipe) versionId: string) {
    return this.plantillas.retirar(versionId);
  }

  @Delete(':versionId')
  @RequierePermiso('plantilla_hc.administrar')
  @ApiOperation({ operationId: 'deletePlantillaHcVersion' })
  @Header('Cache-Control', 'no-store')
  @ApiRespuestasProblema(400, 401, 403, 404, 422)
  eliminarBorrador(@Param('versionId', ParseUUIDPipe) versionId: string) {
    return this.plantillas.eliminarBorrador(versionId);
  }
}
