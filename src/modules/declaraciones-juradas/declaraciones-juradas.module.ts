import { Module } from '@nestjs/common';
import { CursorService } from '../../common/pagination/cursor.service';
import { DeclaracionesJuradasController } from './controllers/declaraciones-juradas.controller';
import { DeclaracionesJuradasRepository } from './repositories/declaraciones-juradas.repository';
import { DeclaracionesJuradasService } from './services/declaraciones-juradas.service';

/**
 * Declaración jurada de lugar de atención y tratamientos a domicilio
 * (RN-3.25 a RN-3.30, ADR 0032). Estrictamente interna/legal: nunca pública.
 */
@Module({
  controllers: [DeclaracionesJuradasController],
  providers: [DeclaracionesJuradasService, DeclaracionesJuradasRepository, CursorService],
})
export class DeclaracionesJuradasModule {}
