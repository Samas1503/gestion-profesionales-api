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
