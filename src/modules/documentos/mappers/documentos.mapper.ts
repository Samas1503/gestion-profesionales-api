import { DocumentoEntity, FaltanteProfesionalEntity } from '../entities/documento.entity';
import { TipoDocumentoEntity } from '../entities/tipo-documento.entity';
import { DocumentoDto, FaltanteProfesionalDto } from '../dto/documento.dto';
import { TipoDocumentoDto } from '../dto/tipo-documento.dto';

export function mapearTipoDocumento(e: TipoDocumentoEntity): TipoDocumentoDto {
  return { id: e.id, codigo: e.codigo, nombre: e.nombre, obligatorio: e.obligatorio };
}

export function mapearDocumento(e: DocumentoEntity): DocumentoDto {
  return {
    id: e.id,
    profesionalId: e.profesionalId,
    tipoDocumento: e.tipoDocumento,
    estado: e.estado,
    anio: e.anio,
    archivoId: e.archivoId,
    motivoRevision: e.motivoRevision,
    revisadoEn: e.revisadoEn,
    presentadoEn: e.presentadoEn,
  };
}

export function mapearFaltante(e: FaltanteProfesionalEntity): FaltanteProfesionalDto {
  return {
    profesional: e.profesional,
    tiposFaltantes: e.tiposFaltantes.map((t) => ({
      id: t.id,
      codigo: t.codigo,
      nombre: t.nombre,
      situacion: t.situacion,
    })),
  };
}
