/** Tipos internos del portal del paciente (etapa 2). Nada de aquí viaja en crudo: los mappers recortan. */

/** Documento del paciente normalizado según RN-2.5 (tipo en mayúsculas, DNI solo dígitos). */
export type DocumentoNormalizado = {
  tipo: string;
  numero: string;
};

/**
 * Identidad de portal extraída del token Bearer firmado (RN-2.28): el tenant
 * ya se verificó contra el slug de la ruta y el documento filtra TODA lectura
 * y escritura; jamás se acepta un documento desde el cliente en las rutas /mios.
 */
export type SesionPortal = {
  tenantId: string;
  documentoTipo: string;
  documentoNumero: string;
};

/** Turno propio tal como lo devuelve turnos_de_documento (mínimo de la spec). */
export type TurnoPacienteEntidad = {
  id: string;
  inicio: string;
  fin: string;
  estado: string;
  profesionalId: string;
  profesionalNombre: string;
};

/** Turno validado por pertenencia documental (turno_de_documento_por_id). */
export type TurnoDocumentoEntidad = {
  id: string;
  profesionalId: string;
  inicio: string;
  fin: string;
  estado: string;
};

/** Hueco libre calculado por la función disponibilidad. */
export type HuecoDisponible = {
  inicio: string;
  fin: string;
};

/** Fila de acciones_turno resuelta con el estado actual del turno (contexto sistema). */
export type AccionTurnoEntidad = {
  accion: 'confirmar' | 'reprogramar';
  turnoId: string;
  usadoEn: string | null;
  expiraEn: string;
  turnoEstado: string;
  profesionalId: string;
  turnoInicio: string;
  turnoFin: string;
};

/** Respuesta del endpoint de enlaces firmados: estado resultante + lo mínimo para seguir el flujo. */
export type AccionTurnoResultado = {
  accion: 'confirmar' | 'reprogramar';
  turnoId: string;
  profesionalId: string;
  estado: string;
  inicio: string;
  fin: string;
};
