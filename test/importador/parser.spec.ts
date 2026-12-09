import { parsearCsv } from '../../src/cli/importador/csv';

describe('parser CSV RFC 4180', () => {
  it('parsea filas simples con coma', () => {
    expect(parsearCsv('a,b,c\n1,2,3\n')).toEqual([
      ['a', 'b', 'c'],
      ['1', '2', '3'],
    ]);
  });

  it('respeta comillas con separador y saltos dentro', () => {
    const resultado = parsearCsv('a,b\n"uno,con,comas","linea1\nlinea2"\n');
    expect(resultado[1]).toEqual(['uno,con,comas', 'linea1\nlinea2']);
  });

  it('escapa comillas dobles por duplicación', () => {
    expect(parsearCsv('a\n"dijo ""hola"""\n')[1]).toEqual(['dijo "hola"']);
  });

  it('usa punto y coma como separador configurable', () => {
    expect(parsearCsv('a;b\n1;2\n', ';')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
  });

  it('quita el BOM UTF-8 del primer encabezado', () => {
    expect(parsearCsv('\ufeffa,b\n1,2\n')[0]).toEqual(['a', 'b']);
  });

  it('admite CRLF y no genera filas vacías finales', () => {
    expect(parsearCsv('a,b\r\n1,2\r\n')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
  });

  it('quita el BOM UTF-8 del primer encabezado', () => {
    expect(parsearCsv('\ufeffa,b\n1,2\n')[0]).toEqual(['a', 'b']);
  });

  it('conserva campos vacíos intermedios', () => {
    expect(parsearCsv('a,b,c\n1,,3\n')[1]).toEqual(['1', '', '3']);
  });
});
