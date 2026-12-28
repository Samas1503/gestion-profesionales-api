import { Body, Controller, Get, Header, HttpCode, Param, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiRespuestasProblema } from '../../../common/decorators/api-respuestas-problema.decorator';
import { RequierePermiso } from '../../../common/decorators/requiere-permiso.decorator';
import { CatalogosClinicosService } from '../services/catalogos-clinicos.service';
import { CodigosQueryDto } from '../dto/clinica.dto';
import { ErrorDeDominio } from '../../../common/errors/error-de-dominio';

/** Catálogos CIE-10/zonas de la plataforma (lectura para profesionales,
 * RN-4A.6) y catálogos clínicos HC resueltos con ajustes del tenant. */
@ApiTags('catalogos')
@Controller({ version: '1' })
export class CatalogosClinicosController {
  constructor(private readonly catalogos: CatalogosClinicosService) {}

  @Get('catalogos/versiones')
  @RequierePermiso('catalogo.leer')
  @ApiOperation({ operationId: 'listCatalogoVersiones' })
  @Header('Cache-Control', 'no-store')
  @ApiRespuestasProblema(401, 403)
  versiones() {
    return this.catalogos.versiones();
  }

  @Get('catalogos/codigos')
  @RequierePermiso('catalogo.leer')
  @ApiOperation({ operationId: 'listCatalogoCodigos' })
  @Header('Cache-Control', 'no-store')
  @ApiRespuestasProblema(400, 401, 403)
  codigos(@Query() query: CodigosQueryDto) {
    return this.catalogos.codigos({
      q: query.q,
      edicion: query.edicion,
      sistema: query.sistema,
      grupo: query.grupo,
      limite: 50,
    });
  }

  @Get('catalogos/zonas')
  @RequierePermiso('catalogo.leer')
  @ApiOperation({ operationId: 'listCatalogoZonas' })
  @Header('Cache-Control', 'no-store')
  @ApiRespuestasProblema(401, 403)
  zonas(@Query('region') region?: string) {
    return this.catalogos.zonas(region);
  }

  @Get('catalogos-hc/:catalogo')
  @RequierePermiso('plantilla_hc.leer')
  @ApiOperation({ operationId: 'getCatalogoHc' })
  @Header('Cache-Control', 'no-store')
  @ApiRespuestasProblema(400, 401, 403, 404)
  catalogoHc(@Param('catalogo') catalogo: string) {
    if (!/^[a-z][a-z0-9_]{0,60}$/.test(catalogo)) throw new ErrorDeDominio('SOLICITUD_INVALIDA');
    return this.catalogos.listarCatalogoHc(catalogo);
  }

  @Put('catalogos-hc/:catalogo/ajustes')
  @HttpCode(200)
  @RequierePermiso('catalogo_hc.ajustar')
  @ApiOperation({ operationId: 'putCatalogoHcAjustes' })
  @Header('Cache-Control', 'no-store')
  @ApiRespuestasProblema(400, 401, 403, 404, 422)
  ajustes(
    @Param('catalogo') catalogo: string,
    @Body()
    body: { ajustes: { itemCodigo: string; accion: string; etiqueta?: string; orden?: number }[] },
  ) {
    if (!/^[a-z][a-z0-9_]{0,60}$/.test(catalogo)) throw new ErrorDeDominio('SOLICITUD_INVALIDA');
    return this.catalogos.configurarAjustes(catalogo, body.ajustes);
  }

  @Post('catalogos-hc/:catalogo/items')
  @RequierePermiso('catalogo_hc.ajustar')
  @ApiOperation({ operationId: 'createCatalogoHcItem' })
  @Header('Cache-Control', 'no-store')
  @ApiRespuestasProblema(400, 401, 403, 404, 409, 422)
  crearItem(
    @Param('catalogo') catalogo: string,
    @Body() body: { codigo: string; etiqueta: string; orden?: number; ambito?: string },
  ) {
    if (!/^[a-z][a-z0-9_]{0,60}$/.test(catalogo)) throw new ErrorDeDominio('SOLICITUD_INVALIDA');
    return this.catalogos.crearItemTenant(catalogo, body);
  }
}
