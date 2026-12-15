/**
 * Contraseñas propias: hash argon2id calculado en la aplicación (nunca en
 * SQL), generación de la contraseña inicial aleatoria y validación de la
 * contraseña nueva. Funciones puras salvo `hashContrasena`/`verificarContrasena`,
 * que usan el paquete argon2.
 *
 * Reglas (orden del responsable del 2026-12-14, con el ajuste 21:16):
 * - Inicial: 8 caracteres aleatorios con generador criptográfico, al menos
 *   una letra, un número y un carácter especial de un set fácil de tipear
 *   (! @ # $ % & * ? - _), sin caracteres ambiguos (0/O, 1/l/I) y sin
 *   comillas, barras ni espacios para no romper el CSV de salida.
 * - Nueva: mínimo 8 caracteres con letra, número y carácter especial del
 *   mismo set, y distinta del DNI de la persona.
 */
import { randomInt } from 'node:crypto';
import argon2 from 'argon2';

const LETRAS = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ'; // sin l, I, O
const DIGITOS = '23456789'; // sin 0 ni 1
export const ESPECIALES_PERMITIDOS = '!@#$%&*?-_';
const ESPECIALES = ESPECIALES_PERMITIDOS;
const TODOS = `${LETRAS}${DIGITOS}${ESPECIALES}`;

export const LONGITUD_INICIAL = 8;
export const LONGITUD_MINIMA_NUEVA = 8;

function tomar(caracteres: string, cantidad: number): string {
  let salida = '';
  for (let i = 0; i < cantidad; i += 1) {
    salida += caracteres.charAt(randomInt(caracteres.length));
  }
  return salida;
}

/** Mezcla aleatoria Fisher-Yates con aleatoriedad criptográfica. */
function mezclar(caracteres: string): string {
  const arr = caracteres.split('');
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr.join('');
}

/**
 * Contraseña inicial de 8 caracteres: una letra, un dígito y un especial
 * garantizados en posiciones aleatorias; el resto sale del alfabeto completo.
 */
export function generarContrasenaInicial(): string {
  const obligatorios = tomar(LETRAS, 1) + tomar(DIGITOS, 1) + tomar(ESPECIALES, 1);
  const resto = tomar(TODOS, LONGITUD_INICIAL - 3);
  return mezclar(obligatorios + resto);
}

export type ErrorContrasenaNueva =
  | 'MUY_CORTA'
  | 'SIN_LETRA'
  | 'SIN_NUMERO'
  | 'SIN_ESPECIAL'
  | 'IGUAL_AL_DNI';

/**
 * Valida la contraseña nueva contra las reglas. `dni` es el DNI normalizado
 * de la persona (puede ser null si todavía no se cargó). Devuelve null si es
 * válida o el primer error encontrado.
 */
export function validarContrasenaNueva(
  nueva: string,
  dni: string | null,
): ErrorContrasenaNueva | null {
  if (nueva.length < LONGITUD_MINIMA_NUEVA) return 'MUY_CORTA';
  if (!/[a-zA-Z]/.test(nueva)) return 'SIN_LETRA';
  if (!/[0-9]/.test(nueva)) return 'SIN_NUMERO';
  if (!/[!@#$%&*?_-]/.test(nueva)) return 'SIN_ESPECIAL';
  if (dni && nueva === dni) return 'IGUAL_AL_DNI';
  return null;
}

/** Hash argon2id con los parámetros por defecto del paquete (OWASP). */
export async function hashContrasena(contrasena: string): Promise<string> {
  return argon2.hash(contrasena);
}

/** Verificación en tiempo constante. Hash malformado o versión distinta: false. */
export async function verificarContrasena(hash: string, contrasena: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, contrasena);
  } catch {
    return false;
  }
}
