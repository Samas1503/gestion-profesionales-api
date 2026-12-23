/** Credencial vigente con los datos del legajo que se imprimen (JOIN con profesionales). */
export type CredencialConLegajo = {
  id: string;
  profesionalId: string;
  nombreCompleto: string;
  matricula: string;
  fotoUrl: string | null;
  tokenVerificacion: string;
  emitidaEn: Date;
};

/**
 * Fila de la galería interna: el profesional siempre existe y la credencial
 * vigente es opcional. El token queda dentro del service/repository y solo se
 * expone embebido en la URL de verificación del DTO.
 */
export type CredencialListadoEntity = {
  profesionalId: string;
  nombreCompleto: string;
  matricula: string;
  fotoUrl: string | null;
  estadoHabilitacion: 'habilitado' | 'no_habilitado' | 'pendiente';
  tokenVerificacion: string | null;
  emitidaEn: Date | null;
};
