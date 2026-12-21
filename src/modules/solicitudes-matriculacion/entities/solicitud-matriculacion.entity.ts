export type EstadoSolicitudMatriculacion = 'nueva' | 'observada' | 'aprobada' | 'rechazada';

export type DocumentoDeclaradoEntity = {
  tipo: string;
  detalle: string | null;
};

export type SolicitudMatriculacionEntity = {
  id: string;
  nombreCompleto: string;
  email: string;
  telefono: string;
  estado: EstadoSolicitudMatriculacion;
  documentos: DocumentoDeclaradoEntity[];
  motivoResolucion: string | null;
  profesionalId: string | null;
  creadoEn: string;
  resueltaEn: string | null;
};
