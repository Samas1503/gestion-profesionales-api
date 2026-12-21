// Capa de mapeo declarativo «encabezado de columna → campo del modelo».
// Se carga desde un JSON indicado por --mapeo y se valida ANTES de leer el CSV:
// un campo destino inexistente es un error de mapeo, no de datos.
//
// TODO(padron): el mapeo definitivo se define cuando el Colegio entregue el
// padrón real. La formación todavía no tiene mapeo: el tipo de fila ya admite
// `formacion` para cuando se defina (ver modelo.ts).

export type CampoDestinoSimple =
  | 'nombreCompleto'
  | 'nombre'
  | 'apellido'
  | 'matricula'
  | 'estadoHabilitacion'
  | 'fechaAltaMatricula'
  | 'especialidades'
  | 'lugarAtencion'
  | 'datosPersonales.dni'
  | 'datosPersonales.fechaNacimiento'
  | 'datosPersonales.telefono'
  | 'datosPersonales.email'
  | 'datosPersonales.domicilio'
  | 'ignorar';

/** `documento:<codigoTipo>`: la celda dice presentado/faltante con año opcional. */
export type CampoDestinoDocumento = `documento:${string}`;

export type CampoDestino = CampoDestinoSimple | CampoDestinoDocumento;

export type EstadoHabilitacion = 'habilitado' | 'no_habilitado' | 'pendiente';

export type Mapeo = {
  separador?: ',' | ';';
  /** Clave: encabezado original del CSV. Valor: campo destino del modelo. */
  columnas: Record<string, CampoDestino>;
  /** Traducción de los valores crudos de estado de la planilla al enum interno. */
  valoresEstado?: Record<string, EstadoHabilitacion>;
};

export const CAMPOS_DESTINO_SIMPLES: readonly CampoDestinoSimple[] = [
  'nombreCompleto',
  'nombre',
  'apellido',
  'matricula',
  'estadoHabilitacion',
  'fechaAltaMatricula',
  'especialidades',
  'lugarAtencion',
  'datosPersonales.dni',
  'datosPersonales.fechaNacimiento',
  'datosPersonales.telefono',
  'datosPersonales.email',
  'datosPersonales.domicilio',
  'ignorar',
];

const PATRON_DOCUMENTO = /^documento:[a-z0-9_-]+$/;

export function esCampoDestinoValido(valor: unknown): valor is CampoDestino {
  if (typeof valor !== 'string') return false;
  return (
    (CAMPOS_DESTINO_SIMPLES as readonly string[]).includes(valor) || PATRON_DOCUMENTO.test(valor)
  );
}

export const ESTADOS_HABILITACION: readonly EstadoHabilitacion[] = [
  'habilitado',
  'no_habilitado',
  'pendiente',
];
