import {
  DocumentoParaFaltantesEntity,
  TipoDocumentoFaltanteEntity,
} from '../entities/profesional.entity';

/**
 * RN-1.18: un tipo obligatorio está sin aprobar cuando no existe ningún
 * documento aprobado de ese tipo. La situación prioriza la fila activa;
 * el año no interviene mientras PA-1.1 no defina periodicidad.
 */
export function calcularTiposFaltantes(
  tipos: TipoDocumentoFaltanteEntity[],
  documentos: DocumentoParaFaltantesEntity[],
): TipoDocumentoFaltanteEntity[] {
  return tipos.flatMap((tipo) => {
    const delTipo = documentos.filter((documento) => documento.tipoDocumentoId === tipo.id);
    if (delTipo.some((documento) => documento.estado === 'aprobado')) return [];
    const situacion = delTipo.some((documento) => documento.estado === 'presentado')
      ? 'en_revision'
      : delTipo.some((documento) => documento.estado === 'observado')
        ? 'observado'
        : delTipo.some((documento) => documento.estado === 'rechazado')
          ? 'rechazado'
          : 'sin_presentar';
    return [{ ...tipo, situacion }];
  });
}
