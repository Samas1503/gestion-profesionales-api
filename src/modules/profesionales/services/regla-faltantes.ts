import {
  DocumentoParaFaltantesEntity,
  TipoDocumentoFaltanteEntity,
} from '../entities/profesional.entity';

function mismoAnio(a: number | null, b: number | null): boolean {
  return a === b;
}

/**
 * RN-1.4: un tipo obligatorio es faltante cuando no tiene documento
 * presentado (del año pedido, o de cualquier año sin filtro), o cuando hay
 * una fila explícita `faltante` que ningún presentado del mismo tipo y año cubre.
 */
export function calcularTiposFaltantes(
  tipos: TipoDocumentoFaltanteEntity[],
  documentos: DocumentoParaFaltantesEntity[],
  anio?: number,
): TipoDocumentoFaltanteEntity[] {
  const delAnio = (documento: DocumentoParaFaltantesEntity) =>
    anio === undefined || documento.anio === anio;
  const presentados = documentos.filter((d) => d.estado === 'presentado');
  const faltantesExplicitos = documentos.filter((d) => d.estado === 'faltante');

  return tipos.filter((tipo) => {
    const presentadosDelTipo = presentados.filter((d) => d.tipoDocumentoId === tipo.id);
    const hayPresentado = presentadosDelTipo.some((d) => delAnio(d));
    if (!hayPresentado) return true;

    return faltantesExplicitos.some((faltante) => {
      if (faltante.tipoDocumentoId !== tipo.id || !delAnio(faltante)) return false;
      const cubierto = presentadosDelTipo.some((presentado) =>
        faltante.anio === null ? true : mismoAnio(presentado.anio, faltante.anio),
      );
      return !cubierto;
    });
  });
}
