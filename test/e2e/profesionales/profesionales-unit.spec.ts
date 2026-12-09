import { ErrorDeDominio } from '../../../src/common/errors/error-de-dominio';
import {
  DocumentoParaFaltantesEntity,
  TipoDocumentoFaltanteEntity,
} from '../../../src/modules/profesionales/entities/profesional.entity';
import {
  armarNombreCompleto,
  validarDatosPlanos,
} from '../../../src/modules/profesionales/services/profesionales.service';
import { calcularTiposFaltantes } from '../../../src/modules/profesionales/services/regla-faltantes';

const tipo = (id: string): TipoDocumentoFaltanteEntity => ({
  id,
  codigo: `codigo_${id}`,
  nombre: `Tipo ${id}`,
});
const doc = (
  tipoDocumentoId: string,
  estado: 'presentado' | 'faltante',
  anio: number | null,
): DocumentoParaFaltantesEntity => ({ tipoDocumentoId, estado, anio });

describe('regla RN-1.4 de documentación faltante', () => {
  const casos: [string, DocumentoParaFaltantesEntity[], number | undefined, boolean][] = [
    ['sin documentos es faltante', [], undefined, true],
    [
      'presentado de cualquier año cubre sin filtro',
      [doc('t1', 'presentado', 2024)],
      undefined,
      false,
    ],
    ['presentado de otro año no cubre el año pedido', [doc('t1', 'presentado', 2024)], 2025, true],
    ['presentado del año pedido cubre', [doc('t1', 'presentado', 2025)], 2025, false],
    [
      'faltante explícito del mismo año queda cubierto por presentado de ese año',
      [doc('t1', 'presentado', 2025), doc('t1', 'faltante', 2025)],
      undefined,
      false,
    ],
    [
      'presentado de 2024 no cubre un faltante explícito de 2025',
      [doc('t1', 'presentado', 2024), doc('t1', 'faltante', 2025)],
      undefined,
      true,
    ],
    [
      'faltante explícito sin año queda cubierto por cualquier presentado',
      [doc('t1', 'presentado', 2024), doc('t1', 'faltante', null)],
      undefined,
      false,
    ],
    [
      'un faltante de otro tipo no afecta',
      [doc('t2', 'faltante', 2025), doc('t1', 'presentado', 2024)],
      undefined,
      false,
    ],
  ];

  it.each(casos)('%s', (_nombre, documentos, anio, esperadoFaltante) => {
    const faltantes = calcularTiposFaltantes([tipo('t1'), tipo('t2')], documentos, anio);
    expect(faltantes.some((t) => t.id === 't1')).toBe(esperadoFaltante);
  });

  it('un tipo sin presentado y con fila explícita aparece una sola vez', () => {
    const faltantes = calcularTiposFaltantes(
      [tipo('t1')],
      [doc('t1', 'faltante', 2025), doc('t1', 'faltante', 2025)],
      2025,
    );
    expect(faltantes).toHaveLength(1);
  });
});

describe('armado de nombreCompleto (D16)', () => {
  it('usa nombreCompleto cuando viene', () => {
    expect(
      armarNombreCompleto({ nombreCompleto: 'Ana Ejemplo', nombre: 'Otro', apellido: 'Nombre' }),
    ).toBe('Ana Ejemplo');
  });

  it('lo arma como "<nombre> <apellido>" cuando faltan nombreCompleto', () => {
    expect(armarNombreCompleto({ nombre: 'Ana', apellido: 'Ejemplo' })).toBe('Ana Ejemplo');
  });

  it.each([[{ nombre: 'Ana' }], [{ apellido: 'Ejemplo' }], [{}]])(
    'rechaza datos incompletos %#',
    (entrada) => {
      expect(() => armarNombreCompleto(entrada)).toThrow(ErrorDeDominio);
    },
  );
});

describe('validación de datos (RN-1.11)', () => {
  it('acepta un objeto plano con string, number, boolean y null', () => {
    expect(validarDatosPlanos({ texto: 'x', numero: 1, activo: false, nada: null })).toEqual({
      texto: 'x',
      numero: 1,
      activo: false,
      nada: null,
    });
  });

  it.each([
    ['objeto anidado', { externo: { interno: 1 } }],
    ['array', { lista: [1] }],
    ['NaN', { numero: Number.NaN }],
    ['Infinity', { numero: Number.POSITIVE_INFINITY }],
    ['prefijo reservado', { _origen: 'importador' }],
  ])('rechaza %s', (_nombre, datos) => {
    expect(() => validarDatosPlanos(datos)).toThrow(ErrorDeDominio);
  });

  it('rechaza 51 claves', () => {
    const datos = Object.fromEntries(Array.from({ length: 51 }, (_, i) => [`c${i}`, i]));
    expect(() => validarDatosPlanos(datos)).toThrow(ErrorDeDominio);
  });

  it('rechaza más de 16 kB', () => {
    expect(() => validarDatosPlanos({ texto: 'x'.repeat(17 * 1024) })).toThrow(ErrorDeDominio);
  });
});
