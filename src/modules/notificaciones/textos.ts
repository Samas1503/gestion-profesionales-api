/**
 * Textos de WhatsApp de la etapa 2 (spec §7 «Textos guía del chatbot y
 * plantillas WhatsApp», borrador a aprobar por el responsable — PA-2.6).
 *
 * Las tres plantillas son las citas literales de la spec. Los textos del
 * chatbot implementan los elementos que la spec describe («saludo y pedido de
 * documento; lista numerada de profesionales; días próximos; huecos del día;
 * resumen y confirmación; despedida con fecha/hora/profesional; aviso de
 * hueco ocupado con oferta actualizada; aviso de tope sin detalle») con tono
 * de usted y sin datos clínicos. Centralizados acá para revisión y aprobación.
 */

export type FechaHoraTurno = { fecha: string; hora: string };

// ── Plantillas literales de la spec ─────────────────────────────────────────

export function textoRecordatorio24h(e: {
  fecha: string;
  hora: string;
  profesional: string;
}): string {
  return `Hola, le recordamos su turno de mañana: ${e.fecha} ${e.hora} con ${e.profesional}. ¿Lo confirma?`;
}

export function textoRecordatorio2h(e: { hora: string; profesional: string }): string {
  return `Su turno es hoy a las ${e.hora} con ${e.profesional}. ¿Lo confirma?`;
}

export function textoOtp(codigo: string): string {
  return `Su código para gestionar sus turnos es ${codigo}. Vence en 10 minutos. Si no lo pidió, ignore este mensaje.`;
}

export const TITULO_BOTON_CONFIRMO = 'Confirmo';
export const TITULO_BOTON_REPROGRAMAR = 'Reprogramar';

// ── Chatbot (elementos de la spec; redacción borrador pendiente PA-2.6) ─────

export const textoSaludo =
  'Hola, es el asistente de turnos del Colegio. Para reservar un turno escríbame su número de documento (solo dígitos, sin puntos). ' +
  'También puede escribir «mis turnos» para ver los suyos o «cancelar» para salir.';

export const textoDocumentoInvalido =
  'No pude leer ese documento. Envíeme solo los dígitos del DNI (7 u 8 números, sin puntos), o «cancelar» para salir.';

export function textoElegirProfesional(nombres: string[]): string {
  const lista = nombres.map((n, i) => `${i + 1}. ${n}`).join('\n');
  return `Estos son los profesionales con agenda disponible. Responda con el número:\n${lista}`;
}

export const textoSinProfesionales =
  'En este momento no hay profesionales con agenda disponible. Intente más tarde.';

export const textoOpcionInvalida =
  'No entendí la opción. Responda con el número de la lista o «cancelar» para salir.';

export function textoElegirDia(dias: string[]): string {
  const lista = dias.map((d, i) => `${i + 1}. ${d}`).join('\n');
  return `Estos son los próximos días con horarios libres. Responda con el número:\n${lista}`;
}

export function textoElegirHueco(horas: string[]): string {
  const lista = horas.map((h, i) => `${i + 1}. ${h}`).join('\n');
  return `Horarios libres ese día. Responda con el número:\n${lista}`;
}

export function textoResumenConfirmacion(e: {
  fecha: string;
  hora: string;
  profesional: string;
}): string {
  return (
    `Reserva a confirmar: ${e.fecha} a las ${e.hora} con ${e.profesional}.\n` +
    'Responda 1 para confirmar, o «cancelar» para salir.'
  );
}

export function textoReservaConfirmada(e: {
  fecha: string;
  hora: string;
  profesional: string;
}): string {
  return `Listo, su turno quedó reservado: ${e.fecha} a las ${e.hora} con ${e.profesional}. Le enviaremos un recordatorio por este medio.`;
}

export function textoReprogramacionConfirmada(e: {
  fecha: string;
  hora: string;
  profesional: string;
}): string {
  return `Listo, su turno se movió: ${e.fecha} a las ${e.hora} con ${e.profesional}.`;
}

export function textoHuecoOcupado(horas: string[]): string {
  const lista = horas.map((h, i) => `${i + 1}. ${h}`).join('\n');
  return `Ese horario ya no está disponible. Estos son los libres ahora:\n${lista}`;
}

export const textoTopeTurnos =
  'No es posible reservar más turnos por ahora con ese documento. Si necesita cambiar uno existente, escriba «mis turnos».';

export const textoCancelado =
  'Dejamos la gestión acá, sin hacer cambios. Cuando quiera, escríbame de nuevo.';

export const textoConversacionVencida =
  'La conversación anterior venció. Empecemos de nuevo: escríbame su número de documento para reservar, o «mis turnos».';

export const textoEnlaceNoValido =
  'Ese enlace o botón ya no está disponible o venció. Si necesita, escríbame para empezar de nuevo.';

export function textoMisTurnos(items: string[]): string {
  const lista = items.map((t, i) => `${i + 1}. ${t}`).join('\n');
  return (
    `Sus próximos turnos:\n${lista}\n\n` +
    'Para cancelar uno responda «cancelar N»; para moverlo de fecha responda «reprogramar N», con N el número de la lista.'
  );
}

export const textoSinTurnos = 'No encontré próximos turnos asociados a este número de teléfono.';

export function textoTurnoCancelado(e: {
  fecha: string;
  hora: string;
  profesional: string;
}): string {
  return `Listo, el turno del ${e.fecha} a las ${e.hora} con ${e.profesional} quedó cancelado.`;
}

export const textoSinHuecosParaMover =
  'No hay horarios libres en los próximos días para mover el turno.';

export const textoDiaSinHuecos = 'Ese día ya no tiene horarios libres.';

export const textoSinHuecosProximos =
  'Ya no quedan horarios libres en los próximos días. Intente más tarde.';

export const textoTurnoNoCancelable = 'Ese turno ya no se pudo cancelar.';

export const textoTurnoNoMovible = 'Ese turno ya no se pudo mover.';

export const textoTurnoNoConfirmable =
  'Ese turno ya no se pudo confirmar. Si necesita ayuda, escríbanos.';

export function textoElegirDiaParaMover(etiquetas: string[]): string {
  return `Para mover su turno, elija el nuevo día:\n${textoElegirDia(etiquetas)}`;
}

export function textoTurnoConfirmado(e: {
  fecha: string;
  hora: string;
  profesional: string;
}): string {
  return `Listo, su turno quedó confirmado: ${e.fecha} a las ${e.hora} con ${e.profesional}. Lo esperamos.`;
}
