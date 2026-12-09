import {
  calcularTiposFaltantes,
  DocumentoParaFaltantes,
} from '../../../src/modules/documentos/services/regla-faltantes';

const TITULO = { id: 't1', codigo: 'titulo', nombre: 'Título habilitante' };
const IDENTIDAD = { id: 't2', codigo: 'documento_identidad', nombre: 'Documento de identidad' };
const TIPOS = [TITULO, IDENTIDAD];

function doc(
  tipoDocumentoId: string,
  estado: 'presentado' | 'faltante',
  anio: number | null,
): DocumentoParaFaltantes {
  return { tipoDocumentoId, estado, anio };
}

/**
 * Tabla de casos de RN-1.4 (etapa 1 §11): la misma regla que aplica la
 * consulta SQL del repository, verificada en memoria.
 * El tipo no obligatorio no entra en `tipos` (lo filtra la consulta), así que
 * nunca puede salir como faltante: caso cubierto también en e2e.
 */
describe('RN-1.4 regla de faltantes: tabla de casos', () => {
  const casos: {
    nombre: string;
    documentos: DocumentoParaFaltantes[];
    anio?: number;
    esperados: string[];
  }[] = [
    {
      nombre: 'obligatorio sin ningún presentado es faltante',
      documentos: [],
      esperados: ['t1', 't2'],
    },
    {
      nombre: 'obligatorio con presentado (sin filtro de año) no es faltante',
      documentos: [doc('t1', 'presentado', 2024)],
      esperados: ['t2'],
    },
    {
      nombre: 'presentado de otro año no cubre cuando se filtra por año',
      documentos: [doc('t1', 'presentado', 2024)],
      anio: 2025,
      esperados: ['t1', 't2'],
    },
    {
      nombre: 'presentado del año filtrado sí cubre',
      documentos: [doc('t1', 'presentado', 2025)],
      anio: 2025,
      esperados: ['t2'],
    },
    {
      nombre: 'fila faltante explícita sin presentado es faltante',
      documentos: [doc('t1', 'faltante', 2025), doc('t2', 'presentado', 2025)],
      esperados: ['t1'],
    },
    {
      nombre: 'fila faltante cubierta por presentado del mismo año no es faltante',
      documentos: [doc('t1', 'faltante', 2025), doc('t1', 'presentado', 2025)],
      esperados: ['t2'],
    },
    {
      nombre: 'fila faltante con presentado de otro año sigue faltante',
      documentos: [
        doc('t1', 'faltante', 2024),
        doc('t1', 'presentado', 2025),
        doc('t2', 'presentado', 2025),
      ],
      esperados: ['t1'],
    },
    {
      nombre: 'fila faltante sin año la cubre cualquier presentado del tipo',
      documentos: [doc('t1', 'faltante', null), doc('t1', 'presentado', 2023)],
      esperados: ['t2'],
    },
    {
      nombre: 'con filtro de año, la faltante explícita de otro año no cuenta',
      documentos: [doc('t1', 'faltante', 2024), doc('t1', 'presentado', 2025)],
      anio: 2025,
      esperados: ['t2'],
    },
    {
      nombre: 'presentado sin año no cuenta cuando se filtra por año',
      documentos: [doc('t1', 'presentado', null), doc('t2', 'presentado', 2025)],
      anio: 2025,
      esperados: ['t1'],
    },
    {
      nombre: 'presentado sin año sí cuenta sin filtro de año',
      documentos: [doc('t1', 'presentado', null), doc('t2', 'presentado', null)],
      esperados: [],
    },
  ];

  it.each(casos)('$nombre', ({ documentos, anio, esperados }) => {
    const resultado = calcularTiposFaltantes(TIPOS, documentos, anio).map((t) => t.id);
    expect(resultado.sort()).toEqual([...esperados].sort());
  });

  it('los tipos no obligatorios no entran en la entrada y por eso nunca salen', () => {
    // El filtro de obligatorio se aplica en la consulta SQL antes de llamar a
    // la regla: acá se documenta que la regla solo opera sobre obligatorios.
    const soloNoObligatorio = calcularTiposFaltantes([], [], undefined);
    expect(soloNoObligatorio).toEqual([]);
  });
});
