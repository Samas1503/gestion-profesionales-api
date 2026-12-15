import {
  calcularTiposFaltantes,
  DocumentoParaFaltantes,
} from '../../../src/modules/documentos/services/regla-faltantes';

const TITULO = { id: 't1', codigo: 'titulo', nombre: 'Título habilitante' };
const IDENTIDAD = { id: 't2', codigo: 'documento_identidad', nombre: 'Documento de identidad' };
const TIPOS = [TITULO, IDENTIDAD];

function doc(
  tipoDocumentoId: string,
  estado: DocumentoParaFaltantes['estado'],
  anio: number | null = null,
): DocumentoParaFaltantes {
  return { tipoDocumentoId, estado, anio };
}

describe('RN-1.18 faltante redefinido: tabla de casos', () => {
  const casos: {
    nombre: string;
    documentos: DocumentoParaFaltantes[];
    esperados: { id: string; situacion: string }[];
  }[] = [
    {
      nombre: 'sin ninguna fila es sin_presentar',
      documentos: [],
      esperados: [
        { id: 't1', situacion: 'sin_presentar' },
        { id: 't2', situacion: 'sin_presentar' },
      ],
    },
    {
      nombre: 'aprobado cubre el tipo aunque haya rechazados históricos',
      documentos: [doc('t1', 'aprobado'), doc('t1', 'rechazado')],
      esperados: [{ id: 't2', situacion: 'sin_presentar' }],
    },
    {
      nombre: 'presentado queda en_revision y no alcanza para cubrir',
      documentos: [doc('t1', 'presentado', 2026)],
      esperados: [
        { id: 't1', situacion: 'en_revision' },
        { id: 't2', situacion: 'sin_presentar' },
      ],
    },
    {
      nombre: 'observado queda observado',
      documentos: [doc('t1', 'observado')],
      esperados: [
        { id: 't1', situacion: 'observado' },
        { id: 't2', situacion: 'sin_presentar' },
      ],
    },
    {
      nombre: 'solo rechazado queda rechazado',
      documentos: [doc('t1', 'rechazado')],
      esperados: [
        { id: 't1', situacion: 'rechazado' },
        { id: 't2', situacion: 'sin_presentar' },
      ],
    },
    {
      nombre: 'la fila activa presentada tiene prioridad sobre rechazos históricos',
      documentos: [doc('t1', 'rechazado'), doc('t1', 'presentado')],
      esperados: [
        { id: 't1', situacion: 'en_revision' },
        { id: 't2', situacion: 'sin_presentar' },
      ],
    },
    {
      nombre: 'el año no interviene mientras no haya periodicidad definida',
      documentos: [doc('t1', 'aprobado', 2020)],
      esperados: [{ id: 't2', situacion: 'sin_presentar' }],
    },
  ];

  it.each(casos)('$nombre', ({ documentos, esperados }) => {
    const resultado = calcularTiposFaltantes(TIPOS, documentos).map((t) => ({
      id: t.id,
      situacion: t.situacion,
    }));
    expect(resultado).toEqual(esperados);
  });
});
