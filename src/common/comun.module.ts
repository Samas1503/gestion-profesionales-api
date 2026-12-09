import { Global, Module } from '@nestjs/common';
import { CursorService } from './pagination/cursor.service';
import { ConfiguracionService } from '../config/configuracion.service';

@Global()
@Module({
  providers: [CursorService, ConfiguracionService],
  exports: [CursorService, ConfiguracionService],
})
export class ComunModule {}
