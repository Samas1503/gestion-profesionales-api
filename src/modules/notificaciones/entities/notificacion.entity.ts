export type CanalNotificacion = 'whatsapp' | 'email';

export type EstadoNotificacion = 'pendiente' | 'enviada' | 'fallida' | 'cancelada';
export const ESTADOS_NOTIFICACION: EstadoNotificacion[] = [
  'pendiente',
  'enviada',
  'fallida',
  'cancelada',
];

export type PlantillaNotificacion =
  'recordatorio_24h' | 'recordatorio_2h' | 'otp_paciente' | 'otp' | 'chatbot' | (string & {});

/** DTO `Notificacion` de la spec §7: nunca incluye `destino` ni `payload`. */
export type NotificacionEntidad = {
  id: string;
  turnoId: string | null;
  canal: CanalNotificacion;
  plantilla: string;
  programadaPara: string;
  estado: EstadoNotificacion;
  intentos: number;
  enviadaEn: string | null;
  ultimoErrorCodigo: string | null;
};

/** Fila enriquecida de `notificaciones_vencidas` (pack operación worker). */
export type NotificacionVencida = {
  id: string;
  plantilla: string;
  destino: string | null;
  payload: Record<string, unknown>;
  turnoId: string | null;
  turnoInicio: string | null;
  turnoFin: string | null;
  profesionalNombre: string | null;
  intentos: number;
};

export type AccionTurno = 'confirmar' | 'reprogramar';

export type AccionResuelta = {
  turnoId: string;
  accion: AccionTurno;
  notificacionId: string | null;
};

export type PasoChatbot =
  | 'documento'
  | 'profesional'
  | 'dia'
  | 'hueco'
  | 'confirmar'
  | 'gestion'
  | 'reprogramar_dia'
  | 'reprogramar_hueco'
  | 'reprogramar_confirmar';

export type ConversacionChatbot = {
  id: string;
  telefono: string;
  paso: PasoChatbot;
  datos: Record<string, unknown>;
  expiraEn: Date;
};

export type TurnoDeTelefono = {
  id: string;
  inicio: string;
  fin: string;
  estado: string;
  profesionalId: string;
  profesionalNombre: string;
  documentoTipo: string;
  documentoNumero: string;
};

export type ProfesionalConAgenda = { id: string; nombreCompleto: string };

export type HuecoDisponible = { inicio: string; fin: string };

export type TenantActivo = { id: string; slug: string; zonaHoraria: string };
