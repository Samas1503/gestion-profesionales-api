import {
  candidatosUsername,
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

describe('candidatosUsername (regla 15/12 07:25)', () => {
  it('caso 1: con segundo nombre, la alternativa usa las dos iniciales', () => {
    // María Isabel Pérez → base mperez, alternativa miperez.
    expect(candidatosUsername('María Isabel', 'Pérez')).toEqual(['mperez', 'miperez']);
  });

  it('caso 2: sin segundo nombre, la alternativa usa dos letras del primer nombre', () => {
    // Mónica Velásquez → base mvelasquez, alternativa movelasquez, sin tildes.
    expect(candidatosUsername('Mónica', 'Velásquez')).toEqual(['mvelasquez', 'movelasquez']);
  });

  it('todo en minúsculas y sin tildes/ñ', () => {
    const c = candidatosUsername('Íñigo Javier', 'Nuñez');
    expect(c[0]).toBe('inunez');
    expect(c[1]).toBe('ijnunez');
    for (const u of c) expect(u).toBe(u.toLowerCase());
  });

  it('no duplica cuando la alternativa queda igual que el base', () => {
    // Primer nombre de una sola letra sin segundo nombre: "dos letras" degradan a una.
    expect(candidatosUsername('M', 'Pérez')).toEqual(['mperez']);
  });

  it('devuelve vacío si no hay nada usable, como el base', () => {
    expect(candidatosUsername('', '')).toEqual([]);
  });

  it('los candidatos cumplen el formato de username', () => {
    for (const u of candidatosUsername('María Isabel', 'Pérez')) {
      expect(usernameValido(u)).toBe(true);
    }
  });
});
