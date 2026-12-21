import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiRespuestasProblema } from '../../../common/decorators/api-respuestas-problema.decorator';
import { RequierePermiso } from '../../../common/decorators/requiere-permiso.decorator';
import { DesignarPersonalDto } from '../dto/registro-usuario.dto';
import { PersonalService } from '../services/personal.service';

@ApiTags('personal')
@Controller({ path: 'personal', version: '1' })
export class PersonalController {
  constructor(private readonly service: PersonalService) {}

  @Post()
  @HttpCode(204)
  @RequierePermiso('personal.designar')
  @ApiOperation({ operationId: 'designarPersonal' })
  @ApiRespuestasProblema(400, 401, 403, 404, 409)
  async designar(@Body() body: DesignarPersonalDto): Promise<void> {
    await this.service.designar(body);
  }
}
