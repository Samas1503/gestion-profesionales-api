export type TipoActividadPanel =
  | 'legajo.crear'
  | 'documento.presentar'
  | 'documento.aprobar'
  | 'documento.observar'
  | 'documento.rechazar'
  | 'credencial.emitir'
  | 'credencial.revocar'
  | 'formacion.validar';

export type ActividadPanelEntity = {
  tipo: TipoActividadPanel;
  ocurridoEn: string;
  profesional: { id: string; nombreCompleto: string; matricula: string } | null;
};

export type PanelResumenEntity = {
  generadoEn: string;
  matriculados: {
    registrados: number;
    habilitados: number;
    noHabilitados: number;
    pendientes: number;
  };
  documentacion: {
    incompletos: number;
    presentacionesEnRevision: number;
  };
  actividadReciente: ActividadPanelEntity[];
};

export type SituacionDocumentoPendiente =
  'sin_presentar' | 'en_revision' | 'observado' | 'rechazado';

export type TipoPendienteEntity = {
  id: string;
  codigo: string;
  nombre: string;
  situacion: SituacionDocumentoPendiente;
};

export type ProfesionalDocumentacionPendienteEntity = {
  profesional: {
    id: string;
    nombreCompleto: string;
    matricula: string;
    estadoHabilitacion: 'habilitado' | 'no_habilitado' | 'pendiente';
  };
  sinPresentar: number;
  enRevision: number;
  observados: number;
  rechazados: number;
  tiposPendientes: TipoPendienteEntity[];
};
