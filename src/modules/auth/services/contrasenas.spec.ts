import {
  generarContrasenaInicial,
  hashContrasena,
  LONGITUD_INICIAL,
  validarContrasenaNueva,
  verificarContrasena,
} from './contrasenas';

describe('generarContrasenaInicial', () => {
  it('tiene 8 caracteres con letra, número y especial', () => {
    for (let i = 0; i < 50; i += 1) {
      const c = generarContrasenaInicial();
      expect(c).toHaveLength(LONGITUD_INICIAL);
      expect(/[a-zA-Z]/.test(c)).toBe(true);
      expect(/[0-9]/.test(c)).toBe(true);
      expect(/[!@#$%&*?_-]/.test(c)).toBe(true);
    }
  });

  it('no usa caracteres ambiguos ni que rompan CSV', () => {
    for (let i = 0; i < 50; i += 1) {
      const c = generarContrasenaInicial();
      expect(c).toMatch(/^[a-zA-Z2-9!@#$%&*?_-]+$/);
      expect(c).not.toMatch(/[01OIl"'/\\,\s]/);
    }
  });

  it('genera valores distintos', () => {
    const valores = new Set(Array.from({ length: 20 }, () => generarContrasenaInicial()));
    expect(valores.size).toBe(20);
  });
});

describe('validarContrasenaNueva', () => {
  it('acepta una contraseña completa', () => {
    expect(validarContrasenaNueva('contrasena-de-prueba-1!', '11111111')).toBeNull();
  });

  it('rechaza corta, sin letra, sin número o sin especial', () => {
    expect(validarContrasenaNueva('Nu1!', null)).toBe('MUY_CORTA');
    expect(validarContrasenaNueva('12345678!', null)).toBe('SIN_LETRA');
    expect(validarContrasenaNueva('abcdefgh!', null)).toBe('SIN_NUMERO');
    expect(validarContrasenaNueva('abc12345', null)).toBe('SIN_ESPECIAL');
  });

  it('igual al DNI queda rechazada siempre (un DNI puro no tiene letra ni especial)', () => {
    expect(validarContrasenaNueva('11111111', '11111111')).not.toBeNull();
  });

  it('la comparación con el DNI es por igualdad exacta y corre sobre el valor completo', () => {
    // Defensa en profundidad: si alguna vez cambian las reglas de composición,
    // la igualdad exacta con el DNI sigue rechazada por su propio motivo.
    expect(validarContrasenaNueva('11111111a!', '11111111')).toBeNull();
  });

  it('el especial tiene que ser del set permitido', () => {
    expect(validarContrasenaNueva('abc12345°', null)).toBe('SIN_ESPECIAL');
    expect(validarContrasenaNueva('abc12345?', null)).toBeNull();
  });
});

describe('hash y verify', () => {
  it('argon2id roundtrip', async () => {
    const hash = await hashContrasena('una-contraseña');
    expect(hash.startsWith('$argon2id$')).toBe(true);
    expect(await verificarContrasena(hash, 'una-contraseña')).toBe(true);
    expect(await verificarContrasena(hash, 'otra')).toBe(false);
  });

  it('hash malformado devuelve false sin tirar', async () => {
    expect(await verificarContrasena('no-es-un-hash', 'x')).toBe(false);
  });
});
