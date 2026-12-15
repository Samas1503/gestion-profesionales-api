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
    expect(sinTildes('canción')).toBe('cancion');
    expect(sinTildes('Nuñez')).toBe('Nunez');
    expect(sinTildes('lápiz')).toBe('lapiz');
  });
});

describe('normalizarDni', () => {
  it('quita puntos, espacios y guiones', () => {
    expect(normalizarDni('11.111.111')).toBe('11111111');
    expect(normalizarDni(' 22.222.222 ')).toBe('22222222');
    expect(normalizarDni('22-222-222')).toBe('22222222');
  });
});

describe('detectarIdentificador', () => {
  it('todo dígitos (con puntos o espacios) es dni', () => {
    expect(detectarIdentificador('11111111')).toEqual({ tipo: 'dni', valor: '11111111' });
    expect(detectarIdentificador('11.111.111')).toEqual({ tipo: 'dni', valor: '11111111' });
  });

  it('con @ es correo en minúsculas', () => {
    expect(detectarIdentificador('Persona@Ejemplo.com')).toEqual({
      tipo: 'correo',
      valor: 'persona@ejemplo.com',
    });
  });

  it('el resto es username en minúsculas', () => {
    expect(detectarIdentificador('JEjemplo')).toEqual({ tipo: 'username', valor: 'jejemplo' });
  });

  it('vacío o solo espacios es null', () => {
    expect(detectarIdentificador('   ')).toBeNull();
  });
});

describe('generarUsernameBase', () => {
  it('inicial del primer nombre + primer apellido', () => {
    expect(generarUsernameBase('Juana', 'Ejemplo')).toBe('jejemplo');
  });

  it('primer nombre y primer apellido de compuestos, sin tildes ni ñ', () => {
    expect(generarUsernameBase('Juana Carmen', 'Ejemplo Prueba')).toBe('jejemplo');
    expect(generarUsernameBase('Iñaki', 'Ñuñez')).toBe('inunez');
  });

  it('sin nombre o apellido usable devuelve null', () => {
    expect(generarUsernameBase('', 'Ejemplo')).toBeNull();
    expect(generarUsernameBase('Juana', '')).toBeNull();
    expect(generarUsernameBase('123', 'Ejemplo')).toBeNull();
  });

  it('el resultado respeta el formato de la base', () => {
    const base = generarUsernameBase('Juana', 'Ejemplo');
    expect(base).not.toBeNull();
    expect(usernameValido(base as string)).toBe(true);
  });
});

describe('candidatosUsername (regla 15/12 07:25)', () => {
  it('caso 1: con segundo nombre, la alternativa usa las dos iniciales', () => {
    // Juana Carmen Ejemplo → base jejemplo, alternativa jcejemplo.
    expect(candidatosUsername('Juana Carmen', 'Ejemplo')).toEqual(['jejemplo', 'jcejemplo']);
  });

  it('caso 2: sin segundo nombre, la alternativa usa dos letras del primer nombre', () => {
    // Pedro Ficticio → base pficticio, alternativa peficticio.
    expect(candidatosUsername('Pedro', 'Ficticio')).toEqual(['pficticio', 'peficticio']);
  });

  it('todo en minúsculas y sin tildes/ñ', () => {
    const c = candidatosUsername('Joaquín José', 'Fícticio');
    expect(c[0]).toBe('jficticio');
    expect(c[1]).toBe('jjficticio');
    for (const u of c) expect(u).toBe(u.toLowerCase());
  });

  it('no duplica cuando la alternativa queda igual que el base', () => {
    // Primer nombre de una sola letra sin segundo nombre: "dos letras" degradan a una.
    expect(candidatosUsername('J', 'Ejemplo')).toEqual(['jejemplo']);
  });

  it('devuelve vacío si no hay nada usable, como el base', () => {
    expect(candidatosUsername('', '')).toEqual([]);
  });

  it('los candidatos cumplen el formato de username', () => {
    for (const u of candidatosUsername('Juana Carmen', 'Ejemplo')) {
      expect(usernameValido(u)).toBe(true);
    }
  });
});
