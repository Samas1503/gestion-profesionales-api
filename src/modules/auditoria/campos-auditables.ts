/**
 * Lista blanca por recurso para el diff de la fila de dominio.
 * Solo estos campos guardan valores en la auditoría; cualquier otro campo
 * modificado figura como «enmascarado». Nunca se guardan valores de
 * dni, fechaNacimiento, telefono, email, domicilio, datos, token*, nota
 * ni cuerpo.
 */
export const CAMPOS_AUDITABLES: Record<string, readonly string[]> = {
  profesional: ['estadoHabilitacion', 'fechaAltaMatricula', 'especialidades', 'localidad'],
  contenido: ['tipo', 'titulo', 'publicado', 'inicio', 'fin', 'abiertoOtrasProvincias'],
  convocatoria: ['apertura', 'cierre', 'cupo', 'destinatarios'],
  inscripcion: ['estado'],
  declaracion_jurada: ['modalidad', 'estado', 'textoVersion'],
  declaracion_jurada_texto: ['version', 'vigente'],
  disertante: [],
  tipo_documento: ['codigo', 'nombre', 'obligatorio'],
  documento: ['estado', 'anio', 'tipoDocumentoId'],
  formacion: ['tipo', 'anio', 'horas', 'estadoValidacion'],
  usuario: ['estado'],
  membresia: ['rol'],
  credencial: [],
};

/** Marca que reemplaza a los valores de campos fuera de la lista blanca. */
export const ENMASCARADO = '«enmascarado»';

/** Prefijos y campos que jamás guardan valor, aunque estuvieran en la lista. */
const PROHIBIDOS = /^(dni|fechaNacimiento|telefono|email|domicilio|datos|token|nota|cuerpo)/;

export function esCampoAuditable(recursoTipo: string, campo: string): boolean {
  if (PROHIBIDOS.test(campo)) return false;
  return (CAMPOS_AUDITABLES[recursoTipo] ?? []).includes(campo);
}
