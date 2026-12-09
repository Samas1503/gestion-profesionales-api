import { Global, Module } from '@nestjs/common';
import { AuditoriaService } from './auditoria.service';
import { AuditoriaRepository } from './auditoria.repository';
@Global()
@Module({ providers: [AuditoriaService, AuditoriaRepository], exports: [AuditoriaService] })
export class AuditoriaModule {}
