import { DocumentoDto, FaltanteProfesionalDto } from '../dto/documento.dto';
import { TipoDocumentoDto } from '../dto/tipo-documento.dto';
import { DocumentoEntity, FaltanteProfesionalEntity } from '../entities/documento.entity';
import { TipoDocumentoEntity } from '../entities/tipo-documento.entity';

export function mapearTipoDocumento(e: TipoDocumentoEntity): TipoDocumentoDto {
  return { id: e.id, codigo: e.codigo, nombre: e.nombre, obligatorio: e.obligatorio };
}

export function mapearDocumento(e: DocumentoEntity): DocumentoDto {
  return {
    id: e.id,
    profesionalId: e.profesionalId,
    tipoDocumento: {
      id: e.tipoDocumento.id,
      codigo: e.tipoDocumento.codigo,
      nombre: e.tipoDocumento.nombre,
    },
    estado: e.estado,
    anio: e.anio,
    presentadoEn: e.presentadoEn,
  };
}

export function mapearFaltante(e: FaltanteProfesionalEntity): FaltanteProfesionalDto {
  return {
    profesional: {
      id: e.profesional.id,
      nombreCompleto: e.profesional.nombreCompleto,
      matricula: e.profesional.matricula,
    },
    tiposFaltantes: e.tiposFaltantes.map((t) => ({ id: t.id, codigo: t.codigo, nombre: t.nombre })),
  };
}
