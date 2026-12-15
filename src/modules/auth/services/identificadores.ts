/**
 * Identificadores de ingreso: username, DNI o correo. Funciones puras,
 * sin base de datos, para probarlas en unit tests.
 *
 * Reglas (orden del responsable del 2026-12-14):
 * - El tipo se detecta en el back: todo dígitos = DNI, contiene @ = correo,
 *   si no = username.
 * - El DNI se normaliza sin puntos ni espacios (quedan solo dígitos).
 * - El username se genera con la inicial del primer nombre + el primer
 *   apellido, en minúsculas, sin tildes ni ñ (ñ pasa a n), sin espacios ni
 *   signos. Ej.: «Juana Ejemplo» → jejemplo; «Pedro Ficticio» → pficticio.
 *   Si ya existe se aplica la regla de desempate; el numérico es el último
 *   recurso: peficticio2.
 */

export type TipoIdentificador = 'username' | 'dni' | 'correo';

/** Quita tildes y diacríticos; la ñ pasa a n antes de descomponer. */
export function sinTildes(valor: string): string {
  return valor.replace(/ñ/g, 'n').replace(/Ñ/g, 'n').normalize('NFD').replace(/[̀-ͯ]/g, '');
}

/** DNI normalizado: solo dígitos, sin puntos, espacios ni guiones. */
export function normalizarDni(valor: string): string {
  return valor.replace(/[^0-9]/g, '');
}

/**
 * Detecta y normaliza el identificador de ingreso. Devuelve null si no hay
 * valor usable. Username y correo comparan en minúsculas; el DNI queda
 * solo con dígitos. Una entrada con @ es correo aunque tenga dígitos.
 */
export function detectarIdentificador(
  crudo: string,
): { tipo: TipoIdentificador; valor: string } | null {
  const limpio = crudo.trim();
  if (!limpio) return null;
  if (limpio.includes('@')) {
    const correo = limpio.toLowerCase();
    return correo.length <= 254 ? { tipo: 'correo', valor: correo } : null;
  }
  const digitos = normalizarDni(limpio);
  if (digitos && /^[0-9.\s-]+$/.test(limpio)) return { tipo: 'dni', valor: digitos };
  const username = limpio.toLowerCase();
  return { tipo: 'username', valor: username };
}

/**
 * Base del username: inicial del primer nombre + primera palabra del
 * apellido, minúsculas, sin tildes/ñ ni signos. Devuelve null si no queda
 * nada usable (el importador tiene que decidir el caso).
 */
export function generarUsernameBase(nombres: string, apellido: string): string | null {
  const primerNombre = nombres.trim().split(/\s+/)[0] ?? '';
  const primerApellido = apellido.trim().split(/\s+/)[0] ?? '';
  const inicial = sinTildes(primerNombre.charAt(0)).toLowerCase();
  const resto = sinTildes(primerApellido)
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
  if (!/^[a-z]$/.test(inicial) || !resto) return null;
  const base = `${inicial}${resto}`;
  return base.length <= 36 ? base : base.slice(0, 36);
}

/**
 * Candidatos de username en orden de preferencia (CAMBIO 15/12 07:25 de la
 * orden). Si el base choca:
 * 1. con segundo nombre: inicial del primer nombre + inicial del segundo +
 *    primer apellido (Juana Carmen Ejemplo → jcejemplo);
 * 2. sin segundo nombre: dos primeras letras del primer nombre + primer
 *    apellido (Pedro Ficticio → peficticio).
 * El sufijo numérico no va acá: es último recurso del importador sobre el
 * último candidato. Devuelve los candidatos sin repetir; puede ser solo el
 * base (o vacío si no hay nada usable, como generarUsernameBase).
 */
export function candidatosUsername(nombres: string, apellido: string): string[] {
  const base = generarUsernameBase(nombres, apellido);
  if (!base) return [];
  const palabras = nombres.trim().split(/\s+/).filter(Boolean);
  const primerApellido = apellido.trim().split(/\s+/)[0] ?? '';
  const resto = sinTildes(primerApellido)
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
  const recortar = (u: string) => (u.length <= 36 ? u : u.slice(0, 36));

  let prefijo: string;
  if (palabras.length > 1) {
    // Iniciales del primer y segundo nombre.
    prefijo = palabras
      .slice(0, 2)
      .map((p) => sinTildes(p.charAt(0)).toLowerCase())
      .join('');
  } else {
    // Dos primeras letras del primer nombre (si tiene una sola, queda igual que el base).
    prefijo = sinTildes(palabras[0] ?? '')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '')
      .slice(0, 2);
  }
  const candidatos = [base];
  if (/^[a-z][a-z0-9]?$/.test(prefijo) && resto) {
    const alternativa = recortar(`${prefijo}${resto}`);
    if (alternativa !== base && /^[a-z][a-z0-9]{1,39}$/.test(alternativa)) {
      candidatos.push(alternativa);
    }
  }
  return candidatos;
}

/** Valida que un username final cumple el formato de la base. */
export function usernameValido(username: string): boolean {
  return /^[a-z][a-z0-9]{1,39}$/.test(username);
}
