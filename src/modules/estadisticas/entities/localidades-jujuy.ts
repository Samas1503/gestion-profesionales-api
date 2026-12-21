/**
 * Localidades de la Provincia de Jujuy para derivar `porLocalidad` desde el
 * texto libre de `profesionales.lugar_atencion` (el campo no es catálogo).
 * La comparación se hace en SQL sin distinguir mayúsculas ni tildes; el orden
 * no importa porque el match toma el nombre más largo que aparece en el texto.
 * Lista de referencia para la demo del Colegio de Podólogos de Jujuy; no es
 * exhaustiva ni de precisión geográfica.
 */
export const LOCALIDADES_JUJUY: readonly string[] = [
  'San Salvador de Jujuy',
  'Palpalá',
  'San Pedro de Jujuy',
  'Libertador General San Martín',
  'Perico',
  'El Carmen',
  'Monterrico',
  'Humahuaca',
  'Tilcara',
  'La Quiaca',
  'Abra Pampa',
  'Yala',
  'Fraile Pintado',
  'Calilegua',
  'Maimará',
  'Purmamarca',
  'Susques',
];
