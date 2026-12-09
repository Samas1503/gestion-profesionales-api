import { randomBytes } from 'node:crypto';
import { ConfigService } from '@nestjs/config';
import { CursorService } from '../../src/common/pagination/cursor.service';
import { ErrorDeDominio } from '../../src/common/errors/error-de-dominio';

// Un solo secreto por corrida, generado: nunca un literal en el repo.
const SECRETO = randomBytes(32).toString('base64url');

function service(): CursorService {
  const config = {
    get: () => ({ cursorSecret: SECRETO }),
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
