import { rolPorCargo } from './cargos';

describe('rolPorCargo', () => {
  it('mapea los tres roles directivos', () => {
    expect(rolPorCargo('Presidente')).toBe('presidencia');
    expect(rolPorCargo('Presidenta')).toBe('presidencia');
    expect(rolPorCargo('Secretaria')).toBe('secretaria');
    expect(rolPorCargo('Secretario')).toBe('secretaria');
    expect(rolPorCargo('Tesorero')).toBe('tesoreria');
    expect(rolPorCargo('Tesorera')).toBe('tesoreria');
  });

  it('tolera tildes, mayúsculas y espacios', () => {
    expect(rolPorCargo('  PRESIDENTE  ')).toBe('presidencia');
    expect(rolPorCargo('secretaría')).toBe('secretaria');
  });

  it('vicepresidencia no tiene rol y cae a profesional', () => {
    expect(rolPorCargo('Vicepresidente')).toBe('profesional');
    expect(rolPorCargo('Vicepresidenta')).toBe('profesional');
  });

  it('tribunal, revisora, vocal y vacío van a profesional', () => {
    expect(rolPorCargo('Tribunal de Ética')).toBe('profesional');
    expect(rolPorCargo('Revisor de Cuentas')).toBe('profesional');
    expect(rolPorCargo('Revisora de Cuentas')).toBe('profesional');
    expect(rolPorCargo('Vocal')).toBe('profesional');
    expect(rolPorCargo('')).toBe('profesional');
  });
});
