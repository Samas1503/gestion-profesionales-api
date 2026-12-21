import { usernameUnico } from './importador';
import type { DriverImportacion } from './importador';

/**
 * Driver falso mínimo para el desempate de usernames: simula los usernames
 * ya ocupados respondiendo la consulta de public.usuarios por username.
 */
function driverConUsuarios(ocupados: string[]): DriverImportacion {
  const set = new Set(ocupados);
  return {
    consultarComoAdministrador: async (sql: string, params?: unknown[]) => {
      if (sql.includes('public.usuarios') && sql.includes('username')) {
        const username = String((params as unknown[])[0]);
        return set.has(username) ? [{ id: 'x' }] : [];
      }
      throw new Error('consulta no esperada en el falso: ' + sql);
    },
    transaccion: async () => {
      throw new Error('no aplica en este test');
    },
  } as unknown as DriverImportacion;
}

describe('usernameUnico (desempate 15/12 07:25)', () => {
  it('base libre: usa el base sin tocar alternativas', async () => {
    const username = await usernameUnico(driverConUsuarios([]), ['jejemplo', 'jcejemplo']);
    expect(username).toBe('jejemplo');
  });

  it('caso 1: base ocupado y hay alternativa de dos iniciales libre', async () => {
    const username = await usernameUnico(driverConUsuarios(['jejemplo']), [
      'jejemplo',
      'jcejemplo',
    ]);
    expect(username).toBe('jcejemplo');
  });

  it('caso 2: base ocupado y hay alternativa de dos letras libre', async () => {
    const username = await usernameUnico(driverConUsuarios(['pficticio']), [
      'pficticio',
      'peficticio',
    ]);
    expect(username).toBe('peficticio');
  });

  it('caso 3: base y alternativa ocupados — recién ahí sufijo numérico sobre la alternativa', async () => {
    const username = await usernameUnico(driverConUsuarios(['pficticio', 'peficticio']), [
      'pficticio',
      'peficticio',
    ]);
    expect(username).toBe('peficticio2');
  });

  it('el numérico crece si también choca', async () => {
    const username = await usernameUnico(
      driverConUsuarios(['pficticio', 'peficticio', 'peficticio2']),
      ['pficticio', 'peficticio'],
    );
    expect(username).toBe('peficticio3');
  });

  it('sin candidatos falla en vez de inventar', async () => {
    await expect(usernameUnico(driverConUsuarios([]), [])).rejects.toThrow('username');
  });
});
