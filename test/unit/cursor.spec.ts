import { ConfigService } from '@nestjs/config';
import { CursorService } from '../../src/common/pagination/cursor.service';
import { ErrorDeDominio } from '../../src/common/errors/error-de-dominio';

function service(): CursorService {
  const config = {
    get: () => ({ cursorSecret: 'secreto-de-prueba-con-al-menos-32-caracteres' }),
  } as unknown as ConfigService;
  return new CursorService(config);
}

describe('CursorService', () => {
  it('codifica y decodifica un cursor', () => {
    const cursor = service().codificar('Ana Ejemplo', '10000000-0000-4000-8000-000000000001');
    expect(service().decodificar(cursor)).toEqual({
      k: 'Ana Ejemplo',
      id: '10000000-0000-4000-8000-000000000001',
    });
  });
  it('rechaza un cursor alterado', () => {
    const cursor = service().codificar('Ana Ejemplo', '10000000-0000-4000-8000-000000000001');
    const alterado = `${cursor.slice(0, -2)}xx`;
    expect(() => service().decodificar(alterado)).toThrow(ErrorDeDominio);
    expect(() => service().decodificar(cursor.slice(0, -3))).toThrow(ErrorDeDominio);
  });
});
