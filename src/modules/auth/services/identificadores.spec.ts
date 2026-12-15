import {
  detectarIdentificador,
  generarUsernameBase,
  normalizarDni,
  sinTildes,
  usernameValido,
} from './identificadores';

describe('sinTildes', () => {
  it('quita tildes y pasa ñ a n', () => {
    expect(sinTildes('María')).toBe('Maria');
    expect(sinTildes('Nuñez')).toBe('Nunez');
    expect(sinTildes('Dávila')).toBe('Davila');
  });
});

describe('normalizarDni', () => {
  it('quita puntos, espacios y guiones', () => {
    expect(normalizarDni('27.234.567')).toBe('27234567');
    expect(normalizarDni(' 20.123.456 ')).toBe('20123456');
    expect(normalizarDni('20-123-456')).toBe('20123456');
  });
});

describe('detectarIdentificador', () => {
  it('todo dígitos (con puntos o espacios) es dni', () => {
    expect(detectarIdentificador('27234567')).toEqual({ tipo: 'dni', valor: '27234567' });
    expect(detectarIdentificador('27.234.567')).toEqual({ tipo: 'dni', valor: '27234567' });
  });

  it('con @ es correo en minúsculas', () => {
    expect(detectarIdentificador('Persona@Ejemplo.com')).toEqual({
      tipo: 'correo',
      valor: 'persona@ejemplo.com',
    });
  });

  it('el resto es username en minúsculas', () => {
    expect(detectarIdentificador('MPardo')).toEqual({ tipo: 'username', valor: 'mpardo' });
  });

  it('vacío o solo espacios es null', () => {
    expect(detectarIdentificador('   ')).toBeNull();
  });
});

describe('generarUsernameBase', () => {
  it('inicial del primer nombre + primer apellido', () => {
    expect(generarUsernameBase('Samuel', 'Paredes')).toBe('sparedes');
  });

  it('primer nombre y primer apellido de compuestos, sin tildes ni ñ', () => {
    expect(generarUsernameBase('María Consuelo', 'Pardo Dávila')).toBe('mpardo');
    expect(generarUsernameBase('Iñaki', 'Ñuñez')).toBe('inunez');
  });

  it('sin nombre o apellido usable devuelve null', () => {
    expect(generarUsernameBase('', 'Paredes')).toBeNull();
    expect(generarUsernameBase('Samuel', '')).toBeNull();
    expect(generarUsernameBase('123', 'Paredes')).toBeNull();
  });

  it('el resultado respeta el formato de la base', () => {
    const base = generarUsernameBase('María', 'Pardo');
    expect(base).not.toBeNull();
    expect(usernameValido(base as string)).toBe(true);
  });
});
