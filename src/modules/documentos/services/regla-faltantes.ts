import { EstadoDocumento, SituacionDocumentoObligatorio } from '../entities/documento.entity';

export type TipoParaFaltantes = { id: string; codigo: string; nombre: string };
export type DocumentoParaFaltantes = {
  tipoDocumentoId: string;
  estado: EstadoDocumento;
  anio: number | null;
};

export type TipoFaltanteCalculado = TipoParaFaltantes & {
  situacion: SituacionDocumentoObligatorio;
};

/**
 * RN-1.18 en memoria: un tipo obligatorio está sin aprobar cuando no existe
 * ningún documento `aprobado` de ese tipo. Ya no hay filas `faltante` ni
 * periodicidad por año mientras PA-1.1 siga abierta. La situación prioriza
 * la fila activa: presentado → en_revision; observado → observado; si solo
 * quedan rechazados → rechazado; si nunca presentó → sin_presentar.
 */
export function calcularTiposFaltantes(
  tipos: TipoParaFaltantes[],
  documentos: DocumentoParaFaltantes[],
): TipoFaltanteCalculado[] {
  return tipos.flatMap((tipo) => {
    const delTipo = documentos.filter((d) => d.tipoDocumentoId === tipo.id);
    if (delTipo.some((d) => d.estado === 'aprobado')) return [];
    const situacion: SituacionDocumentoObligatorio = delTipo.some((d) => d.estado === 'presentado')
      ? 'en_revision'
      : delTipo.some((d) => d.estado === 'observado')
        ? 'observado'
        : delTipo.some((d) => d.estado === 'rechazado')
          ? 'rechazado'
          : 'sin_presentar';
    return [{ ...tipo, situacion }];
  });
}
