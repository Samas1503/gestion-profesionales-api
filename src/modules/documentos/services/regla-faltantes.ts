import { EstadoDocumento } from '../entities/documento.entity';

export type TipoParaFaltantes = { id: string; codigo: string; nombre: string };
export type DocumentoParaFaltantes = {
  tipoDocumentoId: string;
  estado: EstadoDocumento;
  anio: number | null;
};

/**
 * RN-1.4 en memoria (espejo de la consulta SQL del repository, verificada
 * con la tabla de casos de los unitarios): un tipo obligatorio es faltante
 * para un legajo si no existe documento `presentado` de ese tipo (del año
 * pedido, o de cualquier año sin filtro), o si existe una fila `faltante`
 * explícita de ese tipo (y año, si se filtra) sin presentado que la cubra.
 * Un faltante sin año lo cubre cualquier presentado del tipo; uno con año,
 * solo un presentado del mismo año.
 */
export function calcularTiposFaltantes(
  tipos: TipoParaFaltantes[],
  documentos: DocumentoParaFaltantes[],
  anio?: number,
): TipoParaFaltantes[] {
  const delAnio = (d: DocumentoParaFaltantes) => anio === undefined || d.anio === anio;
  const presentados = documentos.filter((d) => d.estado === 'presentado');
  const faltantesExplicitos = documentos.filter((d) => d.estado === 'faltante');

  return tipos.filter((tipo) => {
    const presentadosDelTipo = presentados.filter((d) => d.tipoDocumentoId === tipo.id);
    const hayPresentado = presentadosDelTipo.some((d) => delAnio(d));
    if (!hayPresentado) return true;

    return faltantesExplicitos.some((faltante) => {
      if (faltante.tipoDocumentoId !== tipo.id || !delAnio(faltante)) return false;
      const cubierto = presentadosDelTipo.some((presentado) =>
        faltante.anio === null ? true : presentado.anio === faltante.anio,
      );
      return !cubierto;
    });
  });
}
