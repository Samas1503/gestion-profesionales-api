import { Module } from '@nestjs/common';
import { DocumentosController } from './controllers/documentos.controller';
import { TiposDocumentoController } from './controllers/tipos-documento.controller';
import { DocumentosRepository } from './repositories/documentos.repository';
import { TiposDocumentoRepository } from './repositories/tipos-documento.repository';
import { DocumentosService } from './services/documentos.service';
import { TiposDocumentoService } from './services/tipos-documento.service';

@Module({
  controllers: [TiposDocumentoController, DocumentosController],
  providers: [
    TiposDocumentoService,
    DocumentosService,
    TiposDocumentoRepository,
    DocumentosRepository,
  ],
  exports: [DocumentosService, TiposDocumentoService],
})
export class DocumentosModule {}
