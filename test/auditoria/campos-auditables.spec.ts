import { calcularDiff } from '../../src/modules/auditoria/auditoria.service';
import { ENMASCARADO } from '../../src/modules/auditoria/campos-auditables';

describe('calcularDiff', () => {
  it('guarda valores solo de la lista blanca y enmascara el resto', () => {
    const diff = calcularDiff(
      'profesional',
      { estadoHabilitacion: 'en_tramite', dni: '00000000', igual: 1 },
      { estadoHabilitacion: 'habilitado', dni: '00000001', igual: 1 },
    );
    expect(diff?.estadoHabilitacion).toEqual({ antes: 'en_tramite', despues: 'habilitado' });
    expect(diff?.dni).toBe(ENMASCARADO);
    expect(diff?.igual).toBeUndefined();
  });

  it('devuelve undefined sin antes ni despues o sin cambios', () => {
    expect(calcularDiff('profesional')).toBeUndefined();
    expect(calcularDiff('profesional', { a: 1 }, { a: 1 })).toBeUndefined();
  });

  it('credencial no tiene campos auditables: todo se enmascara', () => {
    const diff = calcularDiff('credencial', { revocada: false }, { revocada: true });
    expect(diff?.revocada).toBe(ENMASCARADO);
  });
});
