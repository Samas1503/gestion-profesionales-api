import { calcularTiposFaltantes } from '../../../src/modules/profesionales/services/regla-faltantes';
import {
  DocumentoParaFaltantesEntity,
  TipoDocumentoFaltanteEntity,
} from '../../../src/modules/profesionales/entities/profesional.entity';

const tipo = (id: string): TipoDocumentoFaltanteEntity => ({
  id,
  codigo: id,
  nombre: id,
  situacion: 'sin_presentar',
});

function doc(
  tipoDocumentoId: string,
  estado: DocumentoParaFaltantesEntity['estado'],
): DocumentoParaFaltantesEntity {
  return { tipoDocumentoId, estado, anio: null };
}

describe('profesionales · RN-1.18 faltante por ausencia de aprobado', () => {
  it('aprobado cubre; presentado, observado, rechazado y ausente conservan su situación', () => {
    const tipos = [tipo('t1'), tipo('t2'), tipo('t3'), tipo('t4'), tipo('t5')];
    const documentos = [
      doc('t1', 'aprobado'),
      doc('t2', 'presentado'),
      doc('t3', 'observado'),
      doc('t4', 'rechazado'),
    ];
    const resultado = calcularTiposFaltantes(tipos, documentos);
    expect(resultado.map((t) => [t.id, t.situacion])).toEqual([
      ['t2', 'en_revision'],
      ['t3', 'observado'],
      ['t4', 'rechazado'],
      ['t5', 'sin_presentar'],
    ]);
  });
});
